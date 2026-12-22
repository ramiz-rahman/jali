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
import { always, eventually, next, now } from "@antithesishq/bombadil";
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

type Box = { id: string; x: number; y: number; w: number; h: number; floating: boolean };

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
    return {
      id: el.dataset.pane!,
      x: r.left,
      y: r.top,
      w: r.right - r.left,
      h: r.bottom - r.top,
      // `floats()`: over the tiles, by design.
      floating: !!el.querySelector('.jali-act-float[aria-pressed="true"]:not([data-sheet])'),
    };
  };
  return [...state.document.querySelectorAll<HTMLElement>("section[data-pane]")]
    .filter(shown)
    .map(seen)
    .filter((b) => b.w > 0 && b.h > 0)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
});

/** A dock (`docks()`, #100) as rendered: every open one, shown or not (an inactive tab at a shared edge is rendered
 *  hidden; a closed dock isn't rendered at all). */
type DockBox = {
  id: string;
  place: string;
  shown: boolean;
  zoomed: boolean;
  full: boolean;
  role: string | null;
  modal: boolean;
  label: string;
  tabs: number;
  selected: number;
  x: number;
  y: number;
  w: number;
  h: number;
};
const docks = extract((state) => {
  const els = [...state.document.querySelectorAll<HTMLElement>(".jali-dock[data-pane]")];
  // The workspace the docks are placed in (a dock on the whole screen is fixed, with no offset parent).
  const ws = els.find((el) => el.offsetParent)?.offsetParent?.getBoundingClientRect();
  const fs = state.document.fullscreenElement;
  const inFullScreen = (el: Element) => !!fs && (fs.contains(el) || el.contains(fs));
  const drawn = (el: Element, r: DOMRect) =>
    state.window.getComputedStyle(el).display !== "none" && r.width > 0 && r.height > 0;
  const list: DockBox[] = els.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      id: el.dataset.pane!,
      place: el.dataset.dock ?? "",
      shown: drawn(el, r) && !el.hasAttribute("data-covered") && !inFullScreen(el),
      zoomed: el.hasAttribute("data-zoomed"),
      full: el.hasAttribute("data-full-screen"),
      role: el.getAttribute("role"),
      modal: el.getAttribute("aria-modal") === "true",
      label: (el.getAttribute("aria-label") ?? "").trim(),
      tabs: el.querySelectorAll(".jali-dock-tabs [role=tab]").length,
      selected: el.querySelectorAll('.jali-dock-tabs [role=tab][aria-selected="true"]').length,
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
    };
  });
  return {
    list,
    ws: ws ? { x: ws.left, y: ws.top, w: ws.width, h: ws.height } : null,
    // Each dock splitter's value beside the size of the dock it controls (width at a side, height at top or bottom).
    dividers: [...state.document.querySelectorAll<HTMLElement>(".jali-dock-divider")].map((d) => {
      const target = state.document.getElementById(d.getAttribute("aria-controls") ?? "");
      const r = target?.getBoundingClientRect();
      const side = d.getAttribute("aria-orientation") === "vertical";
      return {
        edge: d.dataset.dockDivider ?? "",
        now: Number(d.getAttribute("aria-valuenow")),
        size: r ? (side ? r.width : r.height) : null,
        shown: !!target && state.window.getComputedStyle(target).display !== "none",
      };
    }),
    // Below the phone width a workspace shows one pane at a time with a switcher.
    phone: !!state.document.querySelector(".jali-switcher"),
    // The layout behind the docks: inert while a phone sheet or a maximised dock is over it (#167). null: no docks().
    contentInert: (() => {
      const c = state.document.querySelector<HTMLElement>(".jali-dock-content");
      return c ? c.inert : null;
    })(),
    // What the address says is maximised (`zoom`, behind any instance prefix).
    zoomParam:
      [...new URLSearchParams(state.window.location.search)].find(([k]) =>
        k.endsWith("zoom"),
      )?.[1] ?? null,
  };
});

/** Compare open dock IDs across reload. A popped-out dock returns to its saved place
 *  when its window closes, so it belongs on both sides of the comparison. */
const openDocks = extract((state) =>
  [...state.document.querySelectorAll<HTMLElement>(".jali-dock[data-pane]")]
    .map((el) => el.dataset.pane!)
    .sort()
    .join(),
);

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
    // Open docks take room from the layout (#100), and the person's, not the address's: where each is and its size.
    docks: [...state.document.querySelectorAll<HTMLElement>(".jali-dock[data-pane]")]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return `${el.dataset.pane}:${el.dataset.dock}:${Math.round(r.width)}x${Math.round(r.height)}`;
      })
      .sort()
      .join(),
    search: state.window.location.search,
    ...roomSize(layout, page, state.window),
    // At phone width (Single view) the switcher moves focus and leaves the address alone (DECISIONS, 17 Nov): the pane
    // shown there follows focus, so focus is part of the room.
    single: state.document.querySelector(".jali-switcher")
      ? (state.document.querySelector<HTMLElement>("section[data-pane][data-focused]")?.dataset
          .pane ?? null)
      : null,
    // Maximise is in the address, but the address is written in 250 ms slots (url/sync.ts): read from the DOM. A dock
    // maximises too (#100), covering the layout.
    zoomed:
      state.document.querySelector<HTMLElement>("[data-pane][data-zoomed]")?.dataset.pane ?? null,
    // Full screen is view state the address doesn't keep (a reload leaves it).
    full:
      state.document.querySelector<HTMLElement>("[data-pane][data-full-screen]")?.dataset.pane ??
      null,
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

/** Before the first pane is on screen (an app opening its database, or waiting on a feed). Not when `<JaliRoot>` shows
 *  "… could not be shown" with Retry: that is a crash (`noConsoleErrors` has it), and the run goes on from there, by
 *  Retry or a reload, instead of waiting for a boot that never ends. */
const booting = extract(
  (state) =>
    !state.document.querySelector("section[data-pane]") &&
    !state.document.querySelector(".jali-pane-failed"),
);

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
    // A floating pane's Move and Resize.
    floatHandles: [...state.document.querySelectorAll(".jali-float-handle")]
      .filter(shown)
      .map(centre),
    // Docks too (#100): a layout pane dropped on a dock, or a dock's header on a pane, is refused.
    targets: [...state.document.querySelectorAll("section[data-pane], .jali-dock[data-pane]")]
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

/** No two tiles on screen overlap (2 px of tolerance for borders and rounding). A floating pane covers what is under it. */
export const panesNeverOverlap = always(() => {
  if (reshaping.current) return true;
  const p = panes.current.filter((b) => !b.floating);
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
 *  shows the same panes at other widths (packages/core/tests/fuzz.test.ts, MOVED) don't trip it.
 *  Not on a curated page in Split view: its arrangement is the person's, saved for them and not in the link (closing a
 *  pane or "Reset layout to its design" leaves the address as it was), so the room can't name it. */
const addressNamesTheLayout = () => room.current.page !== "split";
export const sameRoomSamePanes = always(
  now(() => {
    // Mid-slide, booting after a reload, or a room the address doesn't describe.
    if (reshaping.current || laidOut.current === "" || !addressNamesTheLayout()) return true;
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
    // Within 250 ms of a resize or a drag the address may not be written yet, and Chrome takes a reload's address before the page
    // hears it is leaving (url/sync.ts): that reload reopens the one before, by design.
    const a = lastAction.current;
    if (a && typeof a === "object" && ("SetViewport" in a || "MouseDrag" in a)) return true;
    const before = room.current.search;
    return next(() => lastAction.current !== "Reload" || room.current.search === before);
  }),
);

// ---------------------------------------------------------------- floating panes (#193)
// Each holds trivially in an app without `floats()`.

/** Every floating pane on screen, unclipped, with the layout it floats in and whether its Dock button can be pressed.
 *  Its Float button is pressed; on a phone (`data-sheet`) the pane waits as a tile. */
const floating = extract((state) =>
  [
    ...state.document.querySelectorAll<HTMLElement>(
      '.jali-act-float[aria-pressed="true"]:not([data-sheet])',
    ),
  ]
    .map((button) => ({ button, el: button.closest<HTMLElement>("section[data-pane]")! }))
    .filter(({ el }) => state.window.getComputedStyle(el).display !== "none")
    .map(({ button, el }) => {
      const r = el.getBoundingClientRect();
      const area = el.parentElement!.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      const at = state.document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return {
        id: el.dataset.pane!,
        focused: el.hasAttribute("data-focused"),
        // A dialog over the workspace (the palette) covers it, as it does every pane.
        dockable: el.contains(at) || !!state.document.querySelector("[role=dialog]"),
        out: Math.max(area.x - r.x, area.y - r.y, r.right - area.right, r.bottom - area.bottom),
      };
    }),
);

/** A floating pane stays inside the layout (in full screen, it has the whole screen). */
export const floatsInsideTheLayout = always(
  () => reshaping.current || !!room.current.full || floating.current.every((f) => f.out <= 2),
);

/** The focused floating pane is on top, so its Dock button can be pressed. */
export const focusedFloatOnTop = always(
  () =>
    reshaping.current ||
    !!room.current.full ||
    floating.current.every((f) => !f.focused || f.dockable),
);

/** A reload brings back the panes that float (they are in the address, written within 250 ms of a change). */
export const reloadKeepsFloats = always(
  now(() => {
    const a = lastAction.current;
    const ids = () =>
      floating.current
        .map((f) => f.id)
        .sort()
        .join();
    if (booting.current || a !== "Wait") return true;
    const before = ids();
    return next(
      () =>
        lastAction.current !== "Reload" ||
        eventually(() => !booting.current && ids() === before).within(30, "seconds"),
    );
  }),
);

// ---------------------------------------------------------------- docks (#100)
// Each holds trivially in an app without `docks()`: no dock is ever rendered.

const EDGES = ["left", "right", "top", "bottom"];
const overlap = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
/** Docks at an edge of the workspace, as laid out (not maximised, not on the whole screen). */
const edgeDocks = () =>
  docks.current.list.filter((d) => d.shown && !d.zoomed && !d.full && EDGES.includes(d.place));

/** A dock at an edge takes room from the layout: it never covers a layout pane on screen (rule 2). */
export const edgeDocksBesidePanes = always(
  () => reshaping.current || edgeDocks().every((d) => panes.current.every((p) => !overlap(d, p))),
);

/** Docks at different edges never overlap: side docks own the corners, top and bottom sit between them (rule 4). */
export const edgeDocksApart = always(() => {
  if (reshaping.current) return true;
  const e = edgeDocks();
  return e.every((a, i) => e.slice(i + 1).every((b) => !overlap(a, b)));
});

/** Side docks run the workspace's full height: as tall as the panes and any top or bottom dock beside them (rule 4). */
export const sideDocksOwnCorners = always(() => {
  if (reshaping.current) return true;
  const e = edgeDocks();
  const sides = e.filter((d) => d.place === "left" || d.place === "right");
  const between = [...panes.current, ...e.filter((d) => d.place === "top" || d.place === "bottom")];
  if (!between.length) return true;
  const top = Math.min(...between.map((b) => b.y));
  const bottom = Math.max(...between.map((b) => b.y + b.h));
  // A curated page in Single view runs to the workspace's edge, and a dock beside it keeps its inset (6 px).
  const slack = room.current.page ? 8 : 2;
  return sides.every((s) => s.y <= top + slack && s.y + s.h >= bottom - slack);
});

/** One dock shows at a place: two at an edge share it as tabs; at most one floats; one phone sheet (rules 4, 7, 9). */
export const oneDockPerPlace = always(() => {
  const shown = docks.current.list.filter((d) => d.shown && !d.zoomed && !d.full);
  const places = shown.map((d) => d.place);
  return new Set(places).size === places.length;
});

/** The docks sharing an edge are all in its tab strip, and exactly one tab is selected. */
export const dockTabsMatchEdge = always(() =>
  edgeDocks().every((d) => {
    const sharing = docks.current.list.filter((o) => o.place === d.place).length;
    return sharing < 2 ? d.tabs === 0 : d.tabs === sharing && d.selected === 1;
  }),
);

/** An open dock can be reached: it shows, or it is a tab in the strip that shows at its place, or it is popped out.
 *  (While a pane or a dock is maximised or on the whole screen, the rest wait behind it.) */
export const openDocksReachable = always(() => {
  if (room.current.zoomed || room.current.full) return true;
  const list = docks.current.list;
  return list.every(
    (d) =>
      d.shown ||
      d.place === "out" ||
      list.some((o) => o.shown && o.place === d.place && o.tabs >= 2),
  );
});

/** A floating dock stays inside the workspace (moved by its header, or floated for lack of room). */
export const floatingDockInside = always(() => {
  const ws = docks.current.ws;
  if (!ws || reshaping.current) return true;
  return docks.current.list
    .filter((d) => d.shown && !d.zoomed && !d.full && d.place === "float")
    .every(
      (d) =>
        d.x >= ws.x - 2 &&
        d.y >= ws.y - 2 &&
        d.x + d.w <= ws.x + ws.w + 2 &&
        d.y + d.h <= ws.y + ws.h + 2,
    );
});

/** A dock splitter states the size its dock has (and a dock divider's range is checked by `dividersInRange`). */
export const dockSplittersTellTheSize = always(
  () =>
    reshaping.current ||
    docks.current.dividers.every(
      (d) => !d.shown || d.size === null || Math.abs(d.size - d.now) <= 1.5,
    ),
);

/** A dock on screen is named by its title: a `complementary` landmark at an edge or floating, a modal `dialog` as a
 *  phone sheet (rule 10, #167). */
export const docksAreNamed = always(() =>
  docks.current.list.every(
    (d) =>
      !d.shown ||
      (d.label !== "" &&
        (d.place === "sheet" ? d.role === "dialog" && d.modal : d.role === "complementary")),
  ),
);

/** The layout behind a phone sheet or a maximised dock can't be reached: it is inert, so Tab, a screen reader and a
 *  click stay with the dock (#167). And it is inert only then: no dock over it, the layout takes input again. */
export const layoutInertOnlyBehindADock = always(() => {
  const { contentInert, list } = docks.current;
  if (contentInert === null || reshaping.current) return true;
  const over = list.some((d) => d.shown && (d.place === "sheet" || (d.zoomed && !d.full)));
  // A dock on the whole screen covers it too (DocksLayer: covered = zoomed || dock full screen).
  const full = list.some((d) => d.full);
  return over || full ? contentInert : !contentInert;
});

/** On a phone an open dock is a sheet over the shown pane; edges and floating don't apply (rule 9). */
export const phoneDocksAreSheets = always(
  () =>
    !docks.current.phone ||
    docks.current.list.every((d) => !d.shown || d.zoomed || d.full || d.place === "sheet"),
);

/** A maximised dock covers the workspace: no layout pane shows beside it (rule 13). */
export const maximisedDockCoversLayout = always(
  () =>
    reshaping.current ||
    !docks.current.list.some((d) => d.shown && d.zoomed && !d.full) ||
    panes.current.length === 0,
);

/** A dock is never in the address, maximised or not (rules 12 and 13): a link shares the work, not the person's tools.
 *  Docks render only while open, so a maximised dock is among them. */
export const docksStayOutOfTheAddress = always(() => {
  const z = docks.current.zoomParam;
  return !z || !docks.current.list.some((d) => d.id === z);
});

/** A reload brings back the docks that were open (personal storage, rule 12): once the app has booted again. */
export const reloadKeepsDocks = always(
  now(() => {
    const before = openDocks.current;
    if (booting.current) return true;
    return next(
      () =>
        lastAction.current !== "Reload" ||
        eventually(() => !booting.current && openDocks.current === before).within(30, "seconds"),
    );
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

/** A floating pane by its Move or Resize: a little way, across the layout, and to its edges (which docks it). */
const dragFloats = actions(() => {
  const { floatHandles, targets, vw, vh } = dragPoints.current;
  return floatHandles.filter(onScreen).flatMap((from) =>
    [
      ...targets,
      { x: from.x + 60, y: from.y + 40 },
      { x: from.x - 60, y: from.y - 40 },
      { x: 3, y: vh / 2 },
      { x: vw - 4, y: vh / 2 },
    ].map((to): ActionTemplate => ({
      MouseDrag: { from, to: clamp(to), steps: [4, 16], delayMillis: [0, 20] },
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
  // Arrows, Home and End: a dock's splitter and its tab strip (#100), a divider, a grid.
  [1, { PressKey: { code: 37 } }],
  [1, { PressKey: { code: 39 } }],
  [1, { PressKey: { code: 38 } }],
  [1, { PressKey: { code: 40 } }],
  [1, { PressKey: { code: 36 } }],
  [1, { PressKey: { code: 35 } }],
]);

/** An app with docks: one is open, or the app has a button for one (Data Studio's "Toggle Scratchpad dock"). */
const dockApp = extract(
  (state) => !!state.document.querySelector('.jali-dock, button[aria-label*="dock" i]'),
);

/** A ⌘K command chosen as a person does: type part of its title, go down to the nth match, press Enter. The dock
 *  commands ("Toggle Diagram", "Move Scratchpad to the bottom", "Float …", "Pop out …") reach every dock and every
 *  place, the ones an app gives no button for included. Synthetic keys, as `chord`'s. */
const command = registerCustomAction(
  "command",
  async (document, window, query: string, nth: number) => {
    const mac = /Mac/.test(window.navigator.platform);
    const frame = () => new Promise((r) => window.requestAnimationFrame(() => r(null)));
    const press = (target: EventTarget, key: string, code: string, mod = false) => {
      const init = {
        key,
        code,
        bubbles: true,
        cancelable: true,
        metaKey: mac && mod,
        ctrlKey: !mac && mod,
      };
      target.dispatchEvent(new KeyboardEvent("keydown", init));
      target.dispatchEvent(new KeyboardEvent("keyup", init));
    };
    press(document.activeElement ?? document.body, "k", "KeyK", true);
    let input: HTMLInputElement | null = null;
    for (let i = 0; i < 60 && !input; i++) {
      await frame();
      input = document.querySelector<HTMLInputElement>("[role=dialog] input[role=combobox]");
    }
    if (!input) return;
    const setValue = Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(input) as object,
      "value",
    )!.set!;
    setValue.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await frame();
    await frame();
    for (let i = 0; i < nth; i++) {
      press(input, "ArrowDown", "ArrowDown");
      await frame();
    }
    press(input, "Enter", "Enter");
    await frame();
  },
);
/** Generic words for any app's docks, Data Studio's two docks and Loan review's notes by name. */
const DOCK_QUERIES = ["Toggle", "Move", "Float", "Pop out", "Scratchpad", "Diagram", "Notes"];
const dockCommands = actions(() =>
  DOCK_QUERIES.flatMap((q) => [0, 1, 2, 3, 4].map((n) => command(q, n))),
).when(() => dockApp.current);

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
  [8, dragFloats],
  [1, actions(() => ["Wait"])],
  [6, resize],
  [4, navigation],
  [8, dockCommands],
]).when(() => !booting.current);
