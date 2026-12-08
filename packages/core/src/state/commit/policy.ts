/**
 * Layout stability: every op declares what it may do to the geometry on screen.
 *  - focus:   nothing moves (focus edge, tab marks, peek).
 *  - swap:    what a slot shows changes; every rect stays the same (a tab chosen, a view put in place of another).
 *  - reshape: rects change; only deliberate gestures (drag, open beside, close, reset). Panes slide to their new place.
 *  - direct:  rects follow the pointer (a divider drag); never animated.
 * In development the commit checks focus and swap ops against the rects before and after, and reports a breach.
 * Each op's row also says which URL history it writes and when its message is said (`POLICY`).
 */
import type { Model } from "../model";
import type { CloseReason, Geometry, HistoryMode, Op } from "./outcome";

export const CLOSE_REASON: Partial<Record<Op, CloseReason>> = {
  close: "close",
  closeOthers: "close",
  dismiss: "close",
  hide: "close",
  openHere: "show",
  focusExisting: "show",
  follow: "show",
  page: "show",
  activate: "show",
  arrive: "address",
  dock: "close",
};

export interface Policy {
  /** "view" ops only touch the view (and patch); "layout" ops commit layout and view together. */
  writes: "view" | "layout";
  /** URL history for a layout change; for a view op, the URL write that always follows it. */
  history: HistoryMode;
  /** "layout": only when the layout changed. "change": when the layout or the focus changed. "always": view ops. */
  announceWhen: "layout" | "change" | "always";
  geometry: Geometry;
}

const view = (history: HistoryMode, geometry: Geometry = "focus"): Policy => ({
  writes: "view",
  history,
  announceWhen: "always",
  geometry,
});
const layout = (
  history: HistoryMode,
  geometry: Geometry,
  announceWhen: "layout" | "change" | "always" = "layout",
): Policy => ({ writes: "layout", history, announceWhen, geometry });

const viewNone = view("none");
const viewReplace = view("replace");
const pushSwap = layout("push", "swap");
const replaceSwap = layout("replace", "swap");
const pushReshape = layout("push", "reshape");
const replaceReshape = layout("replace", "reshape");

export const POLICY: Record<Op, Policy> = {
  focus: viewNone,
  patch: viewNone,
  dock: layout("none", "direct", "always"),
  zoom: view("replace", "reshape"),
  // Where a row that scrolls sideways came to rest: in the link, but Back doesn't step through every swipe.
  scroll: viewReplace,
  // The peek is never in the address (a reload closes it): nothing to write.
  peek: viewNone,
  select: viewReplace,
  // swap: content changes in place
  openHere: pushSwap,
  focusExisting: layout("push", "swap", "change"),
  reveal: replaceSwap,
  tab: replaceSwap,
  // A tab's place in its strip: the group keeps its rect.
  moveTab: pushSwap,
  pinTab: pushSwap,
  swap: pushSwap,
  activate: pushSwap,
  page: layout("push", "swap", "change"),
  // A list's detail follows its selection in place; history is replaced, so Back skips the rows passed through.
  follow: replaceSwap,
  // Keep or release a linked detail: a flag on the pane, nothing moves.
  keep: layout("replace", "focus"),
  // reshape: deliberate gestures
  open: pushReshape,
  split: pushReshape,
  dismiss: pushReshape,
  newTab: pushReshape,
  close: pushReshape,
  closeOthers: pushReshape,
  undo: pushReshape,
  tuck: pushReshape,
  putBack: pushReshape,
  merge: pushReshape,
  unmerge: pushReshape,
  move: pushReshape,
  drop: pushReshape,
  preset: pushReshape,
  resetSizes: replaceReshape,
  wide: replaceReshape,
  arrive: layout("none", "reshape"),
  setLayout: pushReshape,
  // The host closed the pane's object elsewhere: Back never returns to it.
  remove: replaceReshape,
  hide: pushReshape,
  mode: pushReshape,
  // direct: follows the pointer
  resize: layout("debounce", "direct"),
};

/**
 * Ops that never move anything, by contract: a tab chosen or moved in its strip, a pane revealed or pinned, a linked
 * pane kept, a page's view shown in place. Development reports any of them that moves a rect (`unstable`): that is a
 * bug. Other focus and swap ops may change rects with what they show (a record put where a table was stops at its
 * measure); their geometry is measured, not assumed, and panes slide to a new place as for a reshape.
 */
export const STABLE: ReadonlySet<Op> = /* @__PURE__ */ new Set<Op>([
  "focus",
  "tab",
  "reveal",
  "moveTab",
  "pinTab",
  "keep",
]);

/** The geometry on screen: the set of slot rects, whoever fills them. A row that scrolls occupies one slot
 *  (`scrollers`), so switching a stack tab between a scrollable row and a pane keeps the same slot rect (#106). */
export function geometryOf(m: Model): string {
  const vis = m.resolved.panes.filter((b) => !b.hidden);
  const strips = m.resolved.scrollers.filter((s) =>
    s.paneIds.some((id) => vis.some((b) => b.id === id)),
  );
  const clipped = new Set(strips.flatMap((s) => s.paneIds));
  return [...strips.map((s) => s.rect), ...vis.filter((b) => !clipped.has(b.id)).map((b) => b.rect)]
    .map((r) => `${r.x},${r.y},${r.width},${r.height}`)
    .sort()
    .join(" ");
}
