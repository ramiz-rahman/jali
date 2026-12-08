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
  announceWhen: "layout" | "change" = "layout",
): Policy => ({ writes: "layout", history, announceWhen, geometry });

export const POLICY: Record<Op, Policy> = {
  focus: view("none"),
  patch: view("none"),
  zoom: view("replace", "reshape"),
  // Where a row that scrolls sideways came to rest: in the link, but Back doesn't step through every swipe.
  scroll: view("replace"),
  // The peek is never in the address (a reload closes it): nothing to write.
  peek: view("none"),
  select: view("replace"),
  // swap: content changes in place
  openHere: layout("push", "swap"),
  focusExisting: layout("push", "swap", "change"),
  reveal: layout("replace", "swap"),
  tab: layout("replace", "swap"),
  // A tab's place in its strip: the group keeps its rect.
  moveTab: layout("push", "swap"),
  pinTab: layout("push", "swap"),
  swap: layout("push", "swap"),
  activate: layout("push", "swap"),
  page: layout("push", "swap", "change"),
  // A list's detail follows its selection in place; history is replaced, so Back skips the rows passed through.
  follow: layout("replace", "swap"),
  // Keep or release a linked detail: a flag on the pane, nothing moves.
  keep: layout("replace", "focus"),
  // reshape: deliberate gestures
  open: layout("push", "reshape"),
  split: layout("push", "reshape"),
  dismiss: layout("push", "reshape"),
  newTab: layout("push", "reshape"),
  close: layout("push", "reshape"),
  closeOthers: layout("push", "reshape"),
  undo: layout("push", "reshape"),
  tuck: layout("push", "reshape"),
  putBack: layout("push", "reshape"),
  merge: layout("push", "reshape"),
  unmerge: layout("push", "reshape"),
  move: layout("push", "reshape"),
  drop: layout("push", "reshape"),
  preset: layout("push", "reshape"),
  resetSizes: layout("replace", "reshape"),
  wide: layout("replace", "reshape"),
  arrive: layout("none", "reshape"),
  setLayout: layout("push", "reshape"),
  // The host closed the pane's object elsewhere: Back never returns to it.
  remove: layout("replace", "reshape"),
  hide: layout("push", "reshape"),
  mode: layout("push", "reshape"),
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
