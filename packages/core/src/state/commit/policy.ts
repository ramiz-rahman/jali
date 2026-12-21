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

const mapOps = <V>(names: string, value: V): Record<string, V> =>
  Object.fromEntries(names.split(",").map((k) => [k, value]));

export const CLOSE_REASON: Partial<Record<Op, CloseReason>> = /* @__PURE__ */ (() => ({
  ...mapOps("close,closeOthers,dismiss,hide,dock", "close"),
  ...mapOps("openHere,focusExisting,follow,page,activate", "show"),
  arrive: "address",
}))();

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

export const POLICY: Record<Op, Policy> = /* @__PURE__ */ (() =>
  ({
    ...mapOps("focus,patch,peek", view("none")),
    ...mapOps("scroll,select", view("replace")),
    dock: layout("none", "direct", "always"),
    zoom: view("replace", "reshape"),
    ...mapOps("openHere,moveTab,pinTab,swap,activate", layout("push", "swap")),
    ...mapOps("focusExisting,page", layout("push", "swap", "change")),
    ...mapOps("reveal,tab,follow", layout("replace", "swap")),
    keep: layout("replace", "focus"),
    ...mapOps(
      "open,split,dismiss,newTab,close,closeOthers,undo,tuck,putBack,merge,unmerge,move,drop,preset,setLayout,hide,mode",
      layout("push", "reshape"),
    ),
    ...mapOps("resetSizes,wide,remove", layout("replace", "reshape")),
    arrive: layout("none", "reshape"),
    resize: layout("debounce", "direct"),
  }) as Record<Op, Policy>)();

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
