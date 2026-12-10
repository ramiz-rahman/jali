/**
 * Exploratory UI testing with Bombadil (https://github.com/antithesishq/bombadil), Antithesis's property-based fuzzer
 * for web UIs. It drives an example app at random for a while: clicks, typing, Back, Forward and Reload (its defaults),
 * plus what a layout library needs and the defaults never do: resizing the window, dragging dividers and panes, and
 * pressing Jali's keys and chords. In every state it checks the properties below.
 *
 * `node tooling/bombadil.mjs` runs it against each example's dev server: Jali's development checks (layout stability,
 * the J0xx messages) are console.error calls that a production build leaves out, and `noConsoleErrors` reports them.
 * CONTRIBUTING.md, "Exploratory testing", says how to read a run, and what a run reports that isn't a bug.
 */
import { always, next, now } from "@antithesishq/bombadil";
import {
  actions,
  extract,
  registerCustomAction,
  weighted,
  type ActionTemplate,
} from "@antithesishq/bombadil/browser";
import {
  clicks,
  inputs,
  lastAction,
  navigation,
} from "@antithesishq/bombadil/browser/defaults/actions";

// Crashes, rejections, 4xx and 5xx responses, and every console.error: in development, Jali's own reports too.
export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections,
} from "@antithesishq/bombadil/browser/defaults/properties";

// ---------------------------------------------------------------- what is read from the page (each state, as JSON)

type Box = { id: string; x: number; y: number; w: number; h: number };

/** Panes on screen: laid out, not covered by a maximised or full-screen pane, not in the peek sheet. Each is the part
 *  you can see: clipped by any scrolling row it sits in (Trips' week scrolls sideways under the map). The helpers are
 *  inside the extractor because it runs in the page, without this module around it. */
const panes = extract((state): Box[] => {
  type Edges = { left: number; top: number; right: number; bottom: number };
  // Leaving the browser's full screen takes a few frames after Jali drops its mark: until then the browser's own
  // :fullscreen styles keep the pane fixed over the window, in the top layer.
  const fs = state.document.fullscreenElement;
  const fullScreen = (el: Element) => !!fs && (fs === el || fs.contains(el) || el.contains(fs));
  const hidden = (el: Element) =>
    state.window.getComputedStyle(el).display === "none" ||
    el.hasAttribute("data-covered") ||
    el.hasAttribute("data-full-screen");
  const shown = (el: Element) =>
    !hidden(el) && !fullScreen(el) && !el.closest("[data-testid=peek]");
  const ancestors = (el: Element) => {
    const out: Element[] = [];
    for (let a = el.parentElement; a && a !== state.document.body; a = a.parentElement) out.push(a);
    return out;
  };
  const clips = (el: Element) => {
    const cs = state.window.getComputedStyle(el);
    return cs.overflowX !== "visible" || cs.overflowY !== "visible";
  };
  const edges = (el: Element): Edges => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left, top, right, bottom };
  };
  const within = (r: Edges, c: Edges): Edges => ({
    left: Math.max(r.left, c.left),
    top: Math.max(r.top, c.top),
    right: Math.min(r.right, c.right),
    bottom: Math.min(r.bottom, c.bottom),
  });
  const seen = (el: HTMLElement): Box => {
    const r = ancestors(el).filter(clips).map(edges).reduce(within, edges(el));
    return { id: el.dataset.pane!, x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top };
  };
  return [...state.document.querySelectorAll<HTMLElement>("section[data-pane]")]
    .filter(shown)
    .map(seen)
    .filter((b) => b.w > 0 && b.h > 0)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
});

/** Room dimensions: on a curated page, the layout's own box (rail/header collapse changes it without resizing the window). */
const roomSize = (layout: Element | null, page: string | null, win: Window) => {
  const box = page && layout ? layout.getBoundingClientRect() : null;
  return {
    w: box ? Math.round(box.width) : win.innerWidth,
    h: box ? Math.round(box.height) : win.innerHeight,
  };
};

/** What decides the arrangement: the address and the window (DECISIONS, 17 Nov: "a width always gives the same
 *  arrangement"), and the view state the address doesn't carry. */
const room = extract((state) => {
  const layout = state.document.querySelector(".jali-layout");
  const page = layout?.getAttribute("data-page") ?? null;
  return {
    search: state.window.location.search,
    ...roomSize(layout, page, state.window),
    // At phone width (Single view) the switcher moves focus and leaves the address alone (DECISIONS, 17 Nov): the pane
    // shown there follows focus, so focus is part of the room.
    single: state.document.querySelector(".jali-switcher")
      ? (state.document.querySelector<HTMLElement>("section[data-pane][data-focused]")?.dataset
          .pane ?? null)
      : null,
    // Maximise is in the address, but the address is written in 250 ms slots (url/sync.ts): read from the DOM.
    zoomed:
      state.document.querySelector<HTMLElement>("section[data-pane][data-zoomed]")?.dataset.pane ??
      null,
    // Full screen is view state the address doesn't keep (a reload leaves it).
    full:
      state.document.querySelector<HTMLElement>("section[data-pane][data-full-screen]")?.dataset
        .pane ?? null,
    // A curated page's Single or Split view is the person's saved choice, not part of the link (DECISIONS, 19 Nov).
    page,
  };
});

/** Panes slide, and a new one scales in, for up to 220 ms after a reshape (`.is-reshaping`, workspace.css): rects read then are mid-flight. */
const reshaping = extract((state) => !!state.document.querySelector(".jali-layout.is-reshaping"));

/** Every pane laid out (covered ones included), by id: what a room arranges. */
const laidOut = extract((state) =>
  [...state.document.querySelectorAll<HTMLElement>("section[data-pane]")]
    .filter(
      (el) =>
        !el.closest("[data-testid=peek]") && state.window.getComputedStyle(el).display !== "none",
    )
    .map((el) => el.dataset.pane!)
    .sort()
    .join(),
);

/** Pane tab strips whose selection isn't exactly one tab. */
const badTablists = extract((state) =>
  [...state.document.querySelectorAll(".jali-tablist")]
    .map((list) => ({
      label: list.getAttribute("aria-label"),
      tabs: list.querySelectorAll("[role=tab]").length,
      selected: list.querySelectorAll('[role=tab][aria-selected="true"]').length,
    }))
    .filter((l) => l.tabs > 0 && l.selected !== 1),
);

/** Layout dividers whose value is outside the range they state. */
const badDividers = extract((state) =>
  [...state.document.querySelectorAll<HTMLElement>("[role=separator][aria-valuenow]")]
    .map((d) => ({
      label: d.getAttribute("aria-label"),
      now: Number(d.getAttribute("aria-valuenow")),
      min: Number(d.getAttribute("aria-valuemin") ?? "0"),
      max: Number(d.getAttribute("aria-valuemax") ?? "Infinity"),
    }))
    .filter((d) => !Number.isFinite(d.now) || d.now < d.min - 0.5 || d.now > d.max + 0.5),
);

const focusOnBody = extract(
  (state) => !state.document.activeElement || state.document.activeElement === state.document.body,
);

/** Before the first pane is on screen (an app opening its database, or waiting on a feed). */
const booting = extract((state) => !state.document.querySelector("section[data-pane]"));

/** Where drags can start and land: divider centres with their axis, pane headers and tabs, pane centres. */
const dragPoints = extract((state) => {
  const centre = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  };
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && state.window.getComputedStyle(el).visibility !== "hidden";
  };
  return {
    vw: state.window.innerWidth,
    vh: state.window.innerHeight,
    dividers: [...state.document.querySelectorAll("[role=separator][aria-valuenow]")]
      .filter(shown)
      .map((d) => ({ at: centre(d), row: d.getAttribute("aria-orientation") === "vertical" })),
    grips: [...state.document.querySelectorAll(".jali-pane-header, .jali-tablist [role=tab]")]
      .filter(shown)
      .map(centre),
    targets: [...state.document.querySelectorAll("section[data-pane]")]
      .filter(shown)
      .flatMap((p) => {
        const r = p.getBoundingClientRect();
        // The centre, and in from each side: Jali's drop zones (swap, split left, right and below).
        return [
          centre(p),
          { x: Math.round(r.x + r.width * 0.15), y: Math.round(r.y + r.height / 2) },
          { x: Math.round(r.x + r.width * 0.85), y: Math.round(r.y + r.height / 2) },
          { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height * 0.85) },
        ];
      }),
  };
});

// ---------------------------------------------------------------- properties

/** No two panes on screen overlap (2 px of tolerance for borders and rounding). */
export const panesNeverOverlap = always(() => {
  if (reshaping.current) return true;
  const p = panes.current;
  for (let i = 0; i < p.length; i++)
    for (let j = i + 1; j < p.length; j++) {
      const a = p[i]!,
        b = p[j]!;
      const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (dx > 2 && dy > 2) return false;
    }
  return true;
});

/** Every pane tab strip shows exactly one tab. */
export const oneSelectedTab = always(() => badTablists.current.length === 0);

/** A divider never states a value outside its own range. */
export const dividersInRange = always(() => badDividers.current.length === 0);

type Action = typeof lastAction.current;

/** Focus that was somewhere is still somewhere after an action that `counts`: `<body>` is nowhere. */
const keepsFocusAfter = (counts: (a: Action) => boolean) =>
  always(
    now(() => {
      const before = focusOnBody.current;
      return next(() => !counts(lastAction.current) || before || !focusOnBody.current);
    }),
  );

/** A key never drops focus on `<body>`: a closed, tucked or folded pane hands focus on. Real key presses only; Tab past
 *  the last control leaves the page, as on any page, and isn't Jali's to keep. */
export const keysKeepFocus = keepsFocusAfter(
  (a) => !!a && typeof a === "object" && "PressKey" in a && a.PressKey.code !== 9,
);

/** The same for Jali's chords. They are synthetic keydowns (a PressKey has no modifiers), and some that drop focus here
 *  keep it with real keys (Studio and Data Studio, 8 Dec 2026): replay a violation with real keys before believing it. */
export const chordsKeepFocus = keepsFocusAfter(
  (a) => !!a && typeof a === "object" && "Custom" in a,
);

/** Folding comes back: the same address in the same window shows the same panes, whatever happened in between (a
 *  shrink and a grow, a reload, Back). Bounded, so the nested check stays cheap. Ids only: the seeds where a reload
 *  shows the same panes at other widths (packages/core/tests/fuzz.test.ts, MOVED) don't trip it. */
export const sameRoomSamePanes = always(
  now(() => {
    if (reshaping.current || laidOut.current === "") return true; // mid-slide, or booting after a reload
    const key = JSON.stringify(room.current);
    const ids = laidOut.current;
    return always(
      () =>
        reshaping.current ||
        laidOut.current === "" ||
        JSON.stringify(room.current) !== key ||
        laidOut.current === ids,
    ).within(180, "seconds");
  }),
);

/** A reload keeps the address: what the core fuzz test checks in memory, in a real browser with real history. */
export const reloadKeepsAddress = always(
  now(() => {
    // Within 250 ms of a resize the address may not be written yet, and Chrome takes a reload's address before the page
    // hears it is leaving (url/sync.ts): that reload reopens the one before, by design.
    const a = lastAction.current;
    if (a && typeof a === "object" && "SetViewport" in a) return true;
    const before = room.current.search;
    return next(() => lastAction.current !== "Reload" || room.current.search === before);
  }),
);

// Leaks aren't a property here: listener and node counts swing with garbage collection and with what a pane shows (a
// grid is thousands of nodes). Each state's counts are in the trace, to compare after a run.

// ---------------------------------------------------------------- actions

/** Widths that recur, so `sameRoomSamePanes` meets the same room twice: phone, tablet, laptop, desktop. */
const WIDTHS = [390, 768, 1024, 1280, 1440, 1920, 2560];
const resize = actions(() =>
  WIDTHS.flatMap((width) => [
    { SetViewport: { width, height: 900 } },
    { SetViewport: { width, height: 640 } },
  ]),
);

/** Bombadil refuses a point outside the window: every drag stays on screen. */
const onScreen = (p: { x: number; y: number }) =>
  p.x >= 0 && p.y >= 0 && p.x < dragPoints.current.vw && p.y < dragPoints.current.vh;
const clamp = (p: { x: number; y: number }) => ({
  x: Math.max(0, Math.min(dragPoints.current.vw - 1, p.x)),
  y: Math.max(0, Math.min(dragPoints.current.vh - 1, p.y)),
});

const dragDividers = actions(() =>
  dragPoints.current.dividers
    .filter(({ at }) => onScreen(at))
    .flatMap(({ at, row }) =>
      [-320, -90, 90, 320].map((d): ActionTemplate => ({
        MouseDrag: {
          from: at,
          to: clamp(row ? { x: at.x + d, y: at.y } : { x: at.x, y: at.y + d }),
          steps: [4, 16],
          delayMillis: [0, 30],
        },
      })),
    ),
);

const dragPanes = actions(() => {
  const { grips, targets } = dragPoints.current;
  return grips.filter(onScreen).flatMap((from) =>
    targets.filter(onScreen).map((to): ActionTemplate => ({
      MouseDrag: { from, to, steps: [6, 20], delayMillis: [0, 20] },
    })),
  );
});

/** Jali's keymap is mostly chords (Mod+K, then Mod+…). A PressKey sends one key with no modifiers, so a chord is sent
 *  as synthetic keydowns to whatever has focus at each step; Jali's keyboard doesn't check `isTrusted`. */
const chord = registerCustomAction(
  "chord",
  async (
    document,
    window,
    steps: { key: string; code: string; mod: boolean; shift: boolean }[],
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
// The bindings are packages/core/src/commands/keymap.ts's.
const keys = weighted([
  [4, { PressKey: { code: 117 } }], // F6: the next pane
  [2, { PressKey: { code: 27 } }], // Escape
  [2, { PressKey: { code: 9 } }], // Tab
  [1, chord([MODK])], // the palette
  [1, chord([k("Enter", "Enter", true, true)])], // maximise
  [1, chord([MODK, k("ArrowLeft")])], // focus the pane on the left
  [1, chord([MODK, k("ArrowRight", "ArrowRight", true, true)])], // move the pane right
  [1, chord([MODK, k("[", "BracketLeft")])], // tuck
  [1, chord([MODK, k("]", "BracketRight")])], // put back
  [1, chord([MODK, k("Backspace")])], // close
  [1, chord([MODK, k("z", "KeyZ")])], // undo close
  [1, chord([k("\\", "Backslash")])], // split right
  [1, chord([MODK, k("g", "KeyG")])], // merge
]);

/** While an app boots, only wait: a reload then starts the boot again, and an app that boots for seconds (Markets waits
 *  up to 6 s for its feed) would never finish. */
export const waitWhileBooting = actions(() => (booting.current ? ["Wait"] : []));

// The one generator exported besides the wait: exporting `clicks` on its own as well would count it twice.
export const jaliActions = weighted([
  [40, clicks],
  [8, inputs],
  [10, keys],
  [10, dragPanes],
  [6, dragDividers],
  [6, resize],
  [4, navigation],
]).when(() => !booting.current);
