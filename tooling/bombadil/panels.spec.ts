/**
 * The Bombadil spec for Jali's small renderers: `<CompactRoot>` (Data Studio's compact.html) and `mountWorkspace`
 * without React (vanilla.html). Both draw a toolbar with a button per pane beside a desk of `<section>`s, so one set of
 * properties holds for both. `node tooling/bombadil.mjs compact vanilla` runs it; jali.spec.ts is for `<JaliRoot>`.
 */
import { always, eventually, next, now } from "@antithesishq/bombadil";
import { actions, extract, registerCustomAction, weighted } from "@antithesishq/bombadil/browser";
import {
  clicks,
  inputs,
  lastAction,
  navigation,
} from "@antithesishq/bombadil/browser/defaults/actions";

export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from "@antithesishq/bombadil/browser/defaults/properties";

// ---------------------------------------------------------------- what is read from the page

type Rect = { x: number; y: number; w: number; h: number };
const SECTIONS = ".jali-compact > div > section, #desk > section, [data-jali-part=desk] > section";
const BUTTONS = "[role=toolbar] > button";

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

const page = extract((state) => {
  const sections = [...state.document.querySelectorAll<HTMLElement>(SECTIONS)];
  return {
    desk: sections[0]?.parentElement ? rectOf(sections[0].parentElement) : null,
    sections: sections.map((el) => ({
      ...rectOf(el),
      id: el.id,
      label: el.getAttribute("aria-label") ?? "",
      shown: state.window.getComputedStyle(el).display !== "none",
      active: el.hasAttribute("data-active"),
    })),
    buttons: [...state.document.querySelectorAll<HTMLElement>(BUTTONS)].map((el) => ({
      controls: el.getAttribute("aria-controls") ?? "",
      label: (el.textContent ?? "").trim(),
      pressed: el.getAttribute("aria-pressed") === "true",
      stop: el.tabIndex === 0,
    })),
  };
});

const booting = extract((state) => !state.document.querySelector("[role=toolbar] > button"));

/** Where focus is: on <body>, on a toolbar button (its pane), or in a section (its id, and whether that shows). */
const focus = extract((state) => {
  const el = state.document.activeElement;
  const section = el?.closest<HTMLElement>(SECTIONS);
  return {
    onBody: !el || el === state.document.body,
    button: el?.closest(BUTTONS)?.getAttribute("aria-controls") ?? null,
    section: section?.id ?? null,
    hidden: !!section && state.window.getComputedStyle(section).display === "none",
    editor: el instanceof HTMLTextAreaElement ? el.getAttribute("aria-label") : null,
  };
});

/** Each draft, by its section and label. */
const drafts = extract((state) =>
  Object.fromEntries(
    [...state.document.querySelectorAll<HTMLTextAreaElement>("section textarea")].map((t) => [
      `${t.closest("section")!.id} ${t.getAttribute("aria-label")}`,
      t.value,
    ]),
  ),
);

// ---------------------------------------------------------------- properties

type Act = typeof lastAction.current;
const did = (a: Act, what: string) => !!a && typeof a === "object" && what in a;
const pressed = (a: Act, ...codes: number[]) =>
  !!a && typeof a === "object" && "PressKey" in a && codes.includes(a.PressKey.code);
/** The page itself went somewhere: content is mounted again. */
const navigated = (a: Act) => a === "Reload" || a === "Back" || a === "Forward";

const overlap = (a: Rect, b: Rect) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
const shown = () => page.current.sections.filter((s) => s.shown);

/** The page boots, and boots again after a reload, instead of staying empty. */
export const panelsRender = always(
  now(() => !booting.current || eventually(() => !booting.current).within(10, "seconds")),
);

/** No two panes on screen overlap. */
export const panelsApart = always(() =>
  shown().every((a, i, all) => all.slice(i + 1).every((b) => !overlap(a, b))),
);

/** Every pane on screen is inside the desk, with a size. */
export const panelsInsideTheDesk = always(() => {
  const d = page.current.desk;
  return (
    !d ||
    shown().every(
      (s) =>
        s.w > 0 &&
        s.h > 0 &&
        s.x >= d.x - 1 &&
        s.y >= d.y - 1 &&
        s.x + s.w <= d.x + d.w + 1 &&
        s.y + s.h <= d.y + d.h + 1,
    )
  );
});

/** The toolbar has one button per pane, in the panes' names, each naming the section it shows. */
export const toolbarNamesThePanels = always(() => {
  const { buttons, sections } = page.current;
  const byId = new Map(sections.map((s) => [s.id, s]));
  return (
    byId.size === sections.length &&
    buttons.length === sections.length &&
    buttons.every((b) => byId.get(b.controls)?.label === b.label)
  );
});

/** One pane is active: its button is the pressed one and the toolbar's one Tab stop, and it is on screen. */
export const oneActivePanel = always(() => {
  const { buttons, sections } = page.current;
  if (!buttons.length) return true;
  const on = buttons.filter((b) => b.pressed);
  const active = sections.filter((s) => s.active);
  return (
    on.length === 1 &&
    active.length === 1 &&
    active[0]!.id === on[0]!.controls &&
    active[0]!.shown &&
    buttons.every((b) => b.stop === b.pressed)
  );
});

/** Focus inside a pane makes it the active one, and is never in a pane that isn't shown. */
export const focusFollowsTheActivePanel = always(() => {
  const { section, hidden } = focus.current;
  return !section || (!hidden && page.current.sections.some((s) => s.id === section && s.active));
});

/** A draft changes only where the person types: folding, switching, opening or closing another pane never loses one. */
export const draftsKept = always(
  now(() => {
    const before = drafts.current;
    const was = focus.current.editor;
    return next(() => {
      if (booting.current || navigated(lastAction.current)) return true;
      return Object.entries(before).every(([key, text]) => {
        const after = drafts.current[key];
        const typing = [was, focus.current.editor].some((e) => e !== null && key.endsWith(` ${e}`));
        return after === undefined || after === text || typing;
      });
    });
  }),
);

const keepsFocusAfter = (counts: (a: Act) => boolean) =>
  always(
    now(() => {
      const before = focus.current.onBody;
      return next(() => !counts(lastAction.current) || before || !focus.current.onBody);
    }),
  );
/** A key (not Tab) never drops focus on <body>. */
export const panelKeysKeepFocus = keepsFocusAfter((a) => did(a, "PressKey") && !pressed(a, 9));
/** The same for chords, which are synthetic: replay with real keys first. */
export const chordsKeepFocus = keepsFocusAfter((a) => did(a, "Custom"));
/** A window resize never drops focus. */
export const panelResizeKeepsFocus = keepsFocusAfter((a) => did(a, "SetViewport"));
/** A button press (opening, closing, resetting) leaves focus somewhere, even when the button goes with its pane. */
export const panelButtonsKeepFocus = always(
  now(() => {
    if (booting.current) return true;
    return next(() => {
      const a = lastAction.current;
      const button =
        !!a && typeof a === "object" && "Click" in a && a.Click.fingerprint.tag === "button";
      return !button || booting.current || !focus.current.onBody;
    });
  }),
);

/** Left and Right on a toolbar button go to the next or previous one, round the ends. */
export const toolbarArrowsMove = always(
  now(() => {
    const from = focus.current.button;
    const ids = page.current.buttons.map((b) => b.controls);
    return next(() => {
      if (!from || ids.length < 2 || !pressed(lastAction.current, 37, 39)) return true;
      const step = pressed(lastAction.current, 39) ? 1 : -1;
      return focus.current.button === ids[(ids.indexOf(from) + step + ids.length) % ids.length];
    });
  }),
);

/** A reload brings back the same panes, by name, and the same ones on screen. */
export const reloadKeepsPanels = always(
  now(() => {
    // A layout change is written a moment after it (url/sync.ts, persist.ts): a reload right after one may miss it.
    if (booting.current || lastAction.current !== "Wait") return true;
    const names = () =>
      page.current.sections
        .map((s) => `${s.label}${s.shown ? "" : " (folded)"}`)
        .sort()
        .join();
    const before = names();
    return next(
      () =>
        lastAction.current !== "Reload" ||
        eventually(() => !booting.current && names() === before).within(10, "seconds"),
    );
  }),
);

// ---------------------------------------------------------------- actions

const resize = actions(() =>
  [360, 480, 640, 768, 900, 1100, 1440, 1920].flatMap((width) => [
    { SetViewport: { width, height: 900 } },
    { SetViewport: { width, height: 420 } },
  ]),
);

/** Jali's chords, as synthetic keydowns to what has focus (jali.spec.ts). */
const chord = registerCustomAction(
  "chord",
  async (
    document,
    window,
    steps: { key: string; code: string; shift: boolean; mod: boolean }[],
  ) => {
    const mac = /Mac/.test(window.navigator.platform);
    for (const s of steps) {
      const target = document.activeElement ?? document.body;
      const init = {
        key: s.key,
        code: s.code,
        bubbles: true,
        cancelable: true,
        metaKey: mac && s.mod,
        ctrlKey: !mac && s.mod,
        shiftKey: s.shift,
      };
      target.dispatchEvent(new KeyboardEvent("keydown", init));
      target.dispatchEvent(new KeyboardEvent("keyup", init));
      await new Promise((r) => window.requestAnimationFrame(() => r(null)));
    }
  },
);
const k = (key: string, code = key, mod = true, shift = false) => ({ key, code, mod, shift });
const MODK = k("k", "KeyK");
const keys = weighted([
  [5, { PressKey: { code: 117 } }], // F6
  [2, chord([k("F6", "F6", false, true)])], // Shift+F6
  [4, { PressKey: { code: 37 } }],
  [4, { PressKey: { code: 39 } }],
  [1, { PressKey: { code: 13 } }],
  [1, { PressKey: { code: 27 } }],
  [2, { PressKey: { code: 9 } }],
  [1, chord([k("Enter", "Enter", true, true)])], // maximise
  [1, chord([MODK, k("ArrowRight", "ArrowRight", true, true)])], // move right
  [1, chord([MODK, k("[", "BracketLeft")])], // tuck
  [1, chord([MODK, k("]", "BracketRight")])], // put back
  [1, chord([MODK, k("Backspace")])], // close
  [1, chord([MODK, k("z", "KeyZ")])], // undo close
]);

export const waitWhileBooting = actions(() => (booting.current ? ["Wait"] : []));
export const panelActions = weighted([
  [30, clicks],
  [10, inputs],
  [16, keys],
  [10, resize],
  [3, actions(() => ["Wait"])],
  [5, navigation],
]).when(() => !booting.current);
