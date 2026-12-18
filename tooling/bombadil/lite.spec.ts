/**
 * Exploratory UI testing of Jali Lite (`jali-layout/lite`, #145) with Bombadil: Data Studio's lite.html (Launch notes, a
 * row of a list, a detail and a tab group of two note editors) driven at random, with Lite's properties checked in every
 * state. Lite has none of the full workspace's DOM (no `section[data-pane]`, no ⌘K), so it has its own spec rather than
 * a branch of jali.spec.ts.
 *
 * What Lite promises (packages/jali/src/lite/Root.tsx): fixed panels that fold into tabs when the room runs out and come
 * back when it returns, content that stays mounted while another tab shows, resizable splits by pointer and keys, F6
 * between panels, and sizes and tab choices kept in localStorage, never the app's tree.
 *
 * `pnpm bombadil lite` runs it. CONTRIBUTING.md, "Exploratory testing", says how to read a run.
 */
import { always, eventually, next, now } from "@antithesishq/bombadil";
import { actions, extract, registerCustomAction, weighted } from "@antithesishq/bombadil/browser";
import { clicks, inputs, lastAction } from "@antithesishq/bombadil/browser/defaults/actions";

export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from "@antithesishq/bombadil/browser/defaults/properties";

/** lite.tsx's storage key. */
const KEY = "launch-notes-layout";
/** What `tamper` and `forget` leave in sessionStorage: the saved layout they wrote (NONE: none). */
const MARK = "bombadil-lite-tampered";
const NONE = "(none)";
/** Root.tsx draws each bar 38 px tall over its body. */
const BAR = 38;

// ---------------------------------------------------------------- what is read from the page

type Rect = { x: number; y: number; w: number; h: number };
type Body = Rect & { id: string; hidden: boolean; role: string | null; title: string };
type Bar = Rect & {
  tabs: { id: string; controls: string; selected: boolean; x: number; w: number }[];
};
type Grip = Rect & {
  now: number;
  min: number;
  max: number;
  controls: string;
  label: string;
  row: boolean;
};

const lite = extract((state) => {
  const doc = state.document;
  const root = doc.querySelector<HTMLElement>(".jali-lite");
  const rect = (el: Element): Rect => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  const bodies: Body[] = [...doc.querySelectorAll<HTMLElement>(".jali-lite-body")].map((el) => ({
    ...rect(el),
    id: el.id,
    hidden: !!el.hidden || state.window.getComputedStyle(el).display === "none",
    role: el.getAttribute("role"),
    title:
      el.getAttribute("aria-label") ??
      doc.getElementById(el.getAttribute("aria-labelledby") ?? "")?.textContent ??
      "",
  }));
  const bars: Bar[] = [...doc.querySelectorAll<HTMLElement>(".jali-lite-bar")].map((el) => {
    const box = el.getBoundingClientRect();
    return {
      ...rect(el),
      tabs: [...el.querySelectorAll<HTMLElement>("[role=tab]")].map((t) => {
        const r = t.getBoundingClientRect();
        return {
          id: t.id,
          controls: t.getAttribute("aria-controls") ?? "",
          selected: t.getAttribute("aria-selected") === "true",
          // Relative to the bar's own box: a tab scrolled out of a narrow bar is outside 0..bar width.
          x: r.left - box.left,
          w: r.width,
        };
      }),
    };
  });
  const grips: Grip[] = [...doc.querySelectorAll<HTMLElement>(".jali-lite-grip")].map((el) => ({
    ...rect(el),
    now: Number(el.getAttribute("aria-valuenow")),
    min: Number(el.getAttribute("aria-valuemin")),
    max: Number(el.getAttribute("aria-valuemax")),
    controls: el.getAttribute("aria-controls") ?? "",
    label: el.getAttribute("aria-label") ?? "",
    row: el.getAttribute("aria-orientation") === "vertical",
  }));
  // Every id an aria-controls or aria-labelledby in Lite names, and whether it is there (once).
  const refs = root
    ? [...root.querySelectorAll("[aria-controls], [aria-labelledby]")].flatMap((el) =>
        ["aria-controls", "aria-labelledby"]
          .map((a) => el.getAttribute(a))
          .filter((v): v is string => !!v)
          .map((id) => ({ id, found: doc.querySelectorAll(`[id="${CSS.escape(id)}"]`).length })),
      )
    : [];
  return { root: root ? rect(root) : null, bodies, bars, grips, refs };
});

/** Before Lite has measured its box and drawn the panels (or after it crashed: React then leaves #root empty). */
const booting = extract((state) => !state.document.querySelector(".jali-lite-body"));

/** What part of Lite an element is: a panel's body or something in one, a tab, a splitter; null: none of them. */
const partOf = (el: Element | null) => {
  if (!el) return null;
  if (el.getAttribute("role") === "tab") return "tab";
  const part = ["body", "grip"].find((p) => el.classList.contains(`jali-lite-${p}`));
  return part ?? (el.closest(".jali-lite-body") ? "content" : null);
};

/** Where focus is: in Lite or not, on <body>, and the panel it belongs to (a body, or a tab's panel). */
const focus = extract((state) => {
  const el = state.document.activeElement;
  const root = state.document.querySelector(".jali-lite");
  const body = el?.closest<HTMLElement>(".jali-lite-body");
  const kind = partOf(el);
  return {
    inLite: !!el && !!root?.contains(el),
    onBody: !el || el === state.document.body,
    kind,
    pane: body?.id ?? (kind === "tab" ? el!.getAttribute("aria-controls") : null),
    // `hidden` is display: none too.
    inHidden: !!body && state.window.getComputedStyle(body).display === "none",
    editor: el instanceof HTMLTextAreaElement ? (el.getAttribute("aria-label") ?? "") : null,
  };
});

/** Each note editor's text, by its label: a draft the person typed. */
const drafts = extract((state) =>
  Object.fromEntries(
    [...state.document.querySelectorAll<HTMLTextAreaElement>(".jali-lite textarea")].map((t) => [
      t.getAttribute("aria-label") ?? "",
      t.value,
    ]),
  ),
);

/** What a reload must bring back at the same size: the panels shown, their place and size, the chosen tabs. */
const arrangement = extract((state) => ({
  w: state.window.innerWidth,
  h: state.window.innerHeight,
  shown: [...state.document.querySelectorAll<HTMLElement>(".jali-lite-body:not([hidden])")]
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id.replace(/^.*-panel-/, ""), x: r.left, w: r.width };
    })
    .sort((a, b) => a.x - b.x),
  // The saved layout is one this spec wrote (`tamper`, `forget`), not one Lite saved: Lite saves only on a change.
  tampered: (() => {
    try {
      const mark = state.window.sessionStorage.getItem(MARK);
      return mark !== null && mark === (state.window.localStorage.getItem(KEY) ?? NONE);
    } catch {
      return false;
    }
  })(),
}));

/** Grip centres, for drags. */
const dragPoints = extract((state) => ({
  vw: state.window.innerWidth,
  vh: state.window.innerHeight,
  grips: [...state.document.querySelectorAll(".jali-lite-grip")].map((g) => {
    const r = g.getBoundingClientRect();
    return {
      x: Math.round(r.x + r.width / 2),
      y: Math.round(r.y + r.height / 2),
      row: g.getAttribute("aria-orientation") === "vertical",
    };
  }),
}));

// ---------------------------------------------------------------- properties

const overlap = (a: Rect, b: Rect) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
const near = (a: number, b: number, d = 1.5) => Math.abs(a - b) <= d;
const shownBodies = () => lite.current.bodies.filter((b) => !b.hidden);
type Act = typeof lastAction.current;
const isKey = (a: Act, code?: number) =>
  !!a &&
  typeof a === "object" &&
  "PressKey" in a &&
  (code === undefined || a.PressKey.code === code);
const isCustom = (a: Act, name?: string) =>
  !!a && typeof a === "object" && "Custom" in a && (name === undefined || a.Custom.name === name);
const reloads = (a: Act) => a === "Reload";

/** Lite draws: a page that isn't drawn within ten seconds crashed (a bad stored layout, a throw in render). */
export const liteRenders = always(
  now(() => !booting.current || eventually(() => !booting.current).within(10, "seconds")),
);

/** No two panels on screen overlap: bodies, and the bars over them. */
export const litePanelsApart = always(() => {
  const boxes: Rect[] = [...shownBodies(), ...lite.current.bars];
  return boxes.every((a, i) => boxes.slice(i + 1).every((b) => !overlap(a, b)));
});

/** Everything Lite draws stays inside its own box. */
export const liteInsideItsBox = always(() => {
  const r = lite.current.root;
  if (!r) return true;
  const inside = (b: Rect) =>
    b.x >= r.x - 1 && b.y >= r.y - 1 && b.x + b.w <= r.x + r.w + 1 && b.y + b.h <= r.y + r.h + 1;
  return [...shownBodies(), ...lite.current.bars, ...lite.current.grips].every(inside);
});

/** Each panel on screen has its bar on top: as wide as it, ending where it starts. And one bar per panel shown. */
export const liteBarsOnPanels = always(() => {
  const { bars } = lite.current;
  const shown = shownBodies();
  return (
    bars.length === shown.length &&
    shown.every((b) =>
      bars.some((bar) => near(bar.x, b.x) && near(bar.w, b.w) && near(bar.y + BAR, b.y)),
    )
  );
});

/** A tab strip selects exactly one tab; the selected tab's panel shows, under that strip, and its other tabs' don't. */
export const liteTabsMatchPanels = always(() => {
  const byId = new Map(lite.current.bodies.map((b) => [b.id, b]));
  return lite.current.bars.every((bar) => {
    if (!bar.tabs.length) return true;
    const selected = bar.tabs.filter((t) => t.selected);
    if (selected.length !== 1) return false;
    const shown = byId.get(selected[0]!.controls);
    if (!shown || shown.hidden || !near(shown.x, bar.x) || !near(shown.y, bar.y + BAR))
      return false;
    return bar.tabs.filter((t) => !t.selected).every((t) => byId.get(t.controls)?.hidden === true);
  });
});

/** Folding never loses a panel: each one shows, or is a tab in a strip on screen. */
export const litePanelsReachable = always(() => {
  const tabbed = new Set(lite.current.bars.flatMap((b) => b.tabs.map((t) => t.controls)));
  return lite.current.bodies.every((b) => !b.hidden || tabbed.has(b.id));
});

/** The selected tab of a strip is scrolled into its view (Root.tsx scrolls it there after each layout). */
export const liteSelectedTabInView = always(() =>
  lite.current.bars.every((bar) =>
    bar.tabs.every((t) => !t.selected || (t.x >= -1 && t.x + t.w <= bar.w + 1) || t.w > bar.w),
  ),
);

/** Panels stay mounted: the same panels, the same editors, from one state to the next (a reload remounts them). */
export const litePanelsStayMounted = always(
  now(() => {
    if (booting.current) return true;
    const ids = lite.current.bodies.map((b) => b.id).join();
    const editors = Object.keys(drafts.current).join();
    return next(
      () =>
        booting.current ||
        reloads(lastAction.current) ||
        // useId gives new ids after a remount: the panel ids are the same text, or the panels were remounted.
        (lite.current.bodies.map((b) => b.id).join() === ids &&
          Object.keys(drafts.current).join() === editors),
    );
  }),
);

/** A draft changes only where the person is typing: folding, a tab switch, a resize or F6 never loses one. */
export const liteDraftsKept = always(
  now(() => {
    if (booting.current) return true;
    const before = drafts.current;
    const was = focus.current.editor;
    return next(() => {
      if (booting.current || reloads(lastAction.current)) return true;
      return Object.entries(before).every(
        ([label, text]) =>
          drafts.current[label] === text || label === was || label === focus.current.editor,
      );
    });
  }),
);

/** A splitter's value is inside the range it states, and it names the panel it resizes, which is on screen. */
export const liteGripsTellTheTruth = always(() => {
  const byId = new Map(lite.current.bodies.map((b) => [b.id, b]));
  return lite.current.grips.every((g) => {
    const target = byId.get(g.controls);
    return (
      Number.isFinite(g.now) &&
      g.now >= g.min - 0.5 &&
      g.now <= g.max + 0.5 &&
      !!target &&
      !target.hidden &&
      g.label === `Resize ${target.title}`
    );
  });
});

/** A splitter sits in a gap: it covers no panel and no bar. */
export const liteGripsInGaps = always(() =>
  lite.current.grips.every((g) =>
    [...shownBodies(), ...lite.current.bars].every((b) => !overlap(g, b)),
  ),
);

/** Every aria-controls and aria-labelledby names one element that is there. */
export const liteAriaRefsResolve = always(() => lite.current.refs.every((r) => r.found === 1));

/** Focus is never inside a panel that isn't shown. */
export const liteFocusNotHidden = always(() => !focus.current.inHidden);

/** Focus that was in Lite stays in Lite after an action that `counts` (it isn't dropped on <body>). */
const keepsFocusAfter = (counts: (a: Act) => boolean) =>
  always(
    now(() => {
      const before = focus.current;
      return next(() => !counts(lastAction.current) || !before.inLite || focus.current.inLite);
    }),
  );

/** A key (not Tab, which leaves Lite as on any page) never drops focus. */
export const liteKeysKeepFocus = keepsFocusAfter(
  (a) => (isKey(a) && !isKey(a, 9)) || isCustom(a, "key"),
);

/** A window resize never drops focus: the focused panel is revealed when its row folds. */
export const liteResizeKeepsFocus = keepsFocusAfter(
  (a) => !!a && typeof a === "object" && "SetViewport" in a,
);

/** A splitter drag never drops focus (the grip takes it on pointer down). */
export const liteDragsKeepFocus = keepsFocusAfter(
  (a) => !!a && typeof a === "object" && "MouseDrag" in a,
);

/** F6 moves focus to the next panel on screen, when there is more than one. */
export const liteF6MovesOn = always(
  now(() => {
    const before = focus.current;
    const many = shownBodies().length > 1;
    return next(
      () =>
        !isKey(lastAction.current, 117) ||
        !before.inLite ||
        !many ||
        (focus.current.kind === "body" && focus.current.pane !== before.pane),
    );
  }),
);

/** A reload at the same size brings back the same panels in the same places and sizes (sizes and tab choices are kept
 *  in localStorage). */
export const liteReloadKeepsLayout = always(
  now(() => {
    if (booting.current || arrangement.current.tampered) return true;
    const before = arrangement.current;
    return next(
      () =>
        lastAction.current !== "Reload" ||
        eventually(() => {
          const after = arrangement.current;
          return (
            !booting.current &&
            after.shown.length === before.shown.length &&
            after.shown.every(
              (p, i) =>
                p.id === before.shown[i]!.id &&
                near(p.x, before.shown[i]!.x, 2) &&
                near(p.w, before.shown[i]!.w, 2),
            )
          );
        }).within(10, "seconds"),
    );
  }),
);

// ---------------------------------------------------------------- actions

/** Phone to wide desktop, and a short window: widths that recur, so a fold meets its room again. */
const WIDTHS = [360, 480, 640, 760, 900, 1100, 1440, 1920];
const resize = actions(() =>
  WIDTHS.flatMap((width) => [
    { SetViewport: { width, height: 900 } },
    { SetViewport: { width, height: 420 } },
  ]),
);

const onScreen = (p: { x: number; y: number }) =>
  p.x >= 0 && p.y >= 0 && p.x < dragPoints.current.vw && p.y < dragPoints.current.vh;
const clamp = (p: { x: number; y: number }) => ({
  x: Math.max(0, Math.min(dragPoints.current.vw - 1, p.x)),
  y: Math.max(0, Math.min(dragPoints.current.vh - 1, p.y)),
});
const dragGrips = actions(() =>
  dragPoints.current.grips.filter(onScreen).flatMap((g) =>
    [-600, -160, -40, 40, 160, 600].map((d) => ({
      MouseDrag: {
        from: { x: g.x, y: g.y },
        to: clamp(g.row ? { x: g.x + d, y: g.y } : { x: g.x, y: g.y + d }),
        steps: [3, 16] as [number, number],
        delayMillis: [0, 30] as [number, number],
      },
    })),
  ),
);

/** A key with Shift, which a PressKey can't send: a synthetic keydown to the focused element, as React hears it. */
const key = registerCustomAction(
  "key",
  async (document, window, k: string, code: string, shift: boolean) => {
    const target = document.activeElement ?? document.body;
    const init = { key: k, code, bubbles: true, cancelable: true, shiftKey: shift };
    target.dispatchEvent(new KeyboardEvent("keydown", init));
    target.dispatchEvent(new KeyboardEvent("keyup", init));
    await new Promise((r) => window.requestAnimationFrame(() => r(null)));
  },
);

const keys = weighted([
  [6, { PressKey: { code: 117 } }], // F6: the next panel
  [2, key("F6", "F6", true)], // Shift+F6: the one before
  [2, { PressKey: { code: 37 } }], // arrows: a splitter, a tab strip
  [2, { PressKey: { code: 39 } }],
  [1, { PressKey: { code: 38 } }],
  [1, { PressKey: { code: 40 } }],
  [1, { PressKey: { code: 36 } }], // Home, End
  [1, { PressKey: { code: 35 } }],
  [1, { PressKey: { code: 13 } }], // Enter: a splitter's reset, a tab, a launch
  [1, { PressKey: { code: 27 } }], // Escape
  [1, { PressKey: { code: 9 } }], // Tab
  [1, key("ArrowLeft", "ArrowLeft", true)], // Shift+arrow: a splitter's big step
  [1, key("ArrowRight", "ArrowRight", true)],
]);

/** Hides Lite's host for two frames and shows it again (a closed drawer, a hidden route): the panels stay mounted. */
const blink = registerCustomAction("blink", async (document, window) => {
  const host = document.getElementById("root");
  if (!host) return;
  const frame = () => new Promise((r) => window.requestAnimationFrame(() => r(null)));
  host.style.display = "none";
  await frame();
  await frame();
  host.style.display = "";
  await frame();
});

/** Stored preferences that another version, another screen or a person's tinkering could leave: Lite must start from
 *  them or ignore them, never crash. Each rewrites the saved layout; the next Reload reads it. (A custom action that
 *  reloads would leave the run's next state unclear.) */
const tamper = registerCustomAction("tamper", async (_document, window, variant: number) => {
  let saved: Record<string, unknown> = {};
  try {
    saved = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    saved = {};
  }
  const nodes = (saved.nodes ?? {}) as Record<string, Record<string, unknown>>;
  const ids = Object.keys(nodes);
  const each = (f: (n: Record<string, unknown>, id: string) => void) =>
    ids.forEach((id) => nodes[id] && typeof nodes[id] === "object" && f(nodes[id], id));
  const variants: (() => unknown)[] = [
    () => (each((n, id) => (n.weight = id === ids[0] ? 1e7 : 1e-9)), saved),
    () => (each((n) => ((n.weight = 0), (n.userSized = true))), saved),
    () => (each((n) => (n.weight = "3")), saved),
    () => (each((n) => (n.active = "nowhere")), saved),
    () => ({ ...saved, shown: { list: "list", nowhere: "one", one: "list", two: 7 } }),
    () => ({ ...saved, selected: "nowhere" }),
    () => ({ ...saved, nodes: "broken", shown: "broken" }),
    () => ({ ...saved, shape: "row(pane,pane,pane)" }),
    () => ({ ...saved, version: 2 }),
  ];
  const text = variant >= variants.length ? "{not json" : JSON.stringify(variants[variant]!());
  try {
    window.localStorage.setItem(KEY, text);
    window.sessionStorage.setItem(MARK, text);
  } catch {
    // Storage off: nothing to tamper with.
  }
});

/** Forgets the saved layout: the next Reload starts from the app's tree. */
const forget = registerCustomAction("forget", async (_document, window) => {
  window.localStorage.removeItem(KEY);
  window.sessionStorage.setItem(MARK, NONE);
});

/** While Lite isn't drawn, wait; a page that stays blank gets a reload now and then (liteRenders reports it). */
export const waitWhileBooting = actions(() =>
  booting.current ? ["Wait", "Wait", "Wait", "Wait", "Reload"] : [],
);

export const liteActions = weighted([
  [30, clicks],
  [10, inputs],
  [18, keys],
  [12, dragGrips],
  [8, resize],
  [5, actions(() => ["Reload"])],
  [2, actions(() => [blink()])],
  [2, actions(() => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => tamper(v)))],
  [1, actions(() => [forget()])],
]).when(() => !booting.current);
