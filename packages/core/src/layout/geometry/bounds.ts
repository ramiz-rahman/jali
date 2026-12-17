import type { Axis, KindRegistry, LayoutNode } from "../types";
/**
 * What a slot needs and can use. `width`/`height`: minimums (the fit step folds below them). `comfortable` and
 * `maxWidth`: the share rule's targets along a row (see PaneKind); `comfortableHeight` and `maxHeight` the same down
 * a column. The maximums are soft, never a hard cap.
 */
export interface Bounds {
  width: number;
  height: number;
  comfortable: number;
  maxWidth: number;
  comfortableHeight: number;
  maxHeight: number;
}
/** A slot with no needs: what a split measures as before its children are combined. */
export const NO_BOUNDS: Bounds = {
  width: 0,
  height: 0,
  comfortable: 0,
  maxWidth: Infinity,
  comfortableHeight: 0,
  maxHeight: Infinity,
};
/** `home`: for a fold's tab group, the index of the child the slot belongs to (its home pane); -1 for a tab group the
 *  person or the app made, which is measured by all its tabs alike, so their order never changes its size. */
export function combineBounds(
  type: string,
  children: Bounds[],
  gap: number,
  home = 0,
  scroll = false,
): Bounds {
  // A fit can measure this split hundreds of times while replaying folds.
  // Scan its children directly, without allocating six arrays of dimensions.
  const sum = (key: keyof Bounds) => {
    let total = 0;
    for (const c of children) total += c[key];
    return total + Math.max(0, children.length - 1) * gap;
  };
  const max = (key: keyof Bounds) => {
    let value = -Infinity;
    for (const c of children) value = Math.max(value, c[key]);
    return value;
  };
  // The window of a scrolling row must fit its widest comfortable child.
  if (type === "row")
    return {
      width: scroll ? max("comfortable") : sum("width"),
      height: max("height"),
      comfortable: sum("comfortable"),
      maxWidth: sum("maxWidth"),
      comfortableHeight: max("comfortableHeight"),
      maxHeight: max("maxHeight"),
    };
  const width = max("width");
  if (type === "column")
    return {
      width,
      height: sum("height"),
      comfortable: max("comfortable"),
      maxWidth: max("maxWidth"),
      comfortableHeight: sum("comfortableHeight"),
      maxHeight: sum("maxHeight"),
    };
  // Every tab must fit. A fold takes its preferences from its home, a deliberate
  // tab group from its most demanding tab, regardless of which tab is active.
  const own = home < 0 ? undefined : (children[home] ?? children[0]);
  const height = max("height");
  const comfortable = Math.max(width, own?.comfortable ?? max("comfortable"));
  const comfortableHeight = Math.max(height, own?.comfortableHeight ?? max("comfortableHeight"));
  return {
    width,
    height,
    comfortable,
    comfortableHeight,
    maxWidth: Math.max(comfortable, own?.maxWidth ?? max("maxWidth")),
    maxHeight: Math.max(comfortableHeight, own?.maxHeight ?? max("maxHeight")),
  };
}
export function bounds(node: LayoutNode, kinds: KindRegistry, gap: number): Bounds {
  if (node.type !== "pane")
    return combineBounds(
      node.type,
      node.children.map((c) => bounds(c, kinds, gap)),
      gap,
      node.type === "stack" ? -1 : 0,
      node.type === "row" && node.scroll === "x",
    );
  const kind = Object.hasOwn(kinds, node.ref.kind) ? kinds[node.ref.kind] : undefined;
  if (!kind) throw new Error(`Unknown pane kind: ${node.ref.kind}`);
  const comfortable = Math.max(kind.minWidth, kind.comfortableWidth ?? kind.minWidth);
  const comfortableHeight = Math.max(kind.minHeight, kind.comfortableHeight ?? kind.minHeight);
  return {
    width: kind.minWidth,
    height: kind.minHeight,
    comfortable,
    maxWidth: Math.max(comfortable, kind.maxWidth ?? Infinity),
    comfortableHeight,
    maxHeight: Math.max(comfortableHeight, kind.maxHeight ?? Infinity),
  };
}
export function minSize(node: LayoutNode, kinds: KindRegistry, gap: number, axis: Axis): number {
  const b = bounds(node, kinds, gap);
  return axis === "row" ? b.width : b.height;
}
