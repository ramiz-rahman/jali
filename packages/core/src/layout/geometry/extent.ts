import type { Axis, PaneBox, ResolvedLayout } from "../types";
/** Extent of the shown members of a slot along an axis, including any internal gaps. */
export function extentAlong(boxes: readonly PaneBox[], ids: readonly string[], axis: Axis): number {
  const want = new Set(ids);
  let min = Infinity,
    max = -Infinity;
  for (const { id, hidden, rect } of boxes) {
    if (hidden || !want.has(id)) continue;
    const a = axis === "row" ? rect.x : rect.y;
    const z = a + (axis === "row" ? rect.width : rect.height);
    if (a < min) min = a;
    if (z > max) max = z;
  }
  return min === Infinity ? 0 : max - min;
}

/**
 * The same, in a resolved layout, where a row that scrolls counts as its window: when every pane of a strip is
 * among `ids`, the strip takes the room its window does, not the length of its content. (A divider beside a strip
 * shares out the window; one inside it measures its children along the content, as `extentAlong` does.)
 */
export function extentIn(resolved: ResolvedLayout, ids: readonly string[], axis: Axis): number {
  let boxes: readonly PaneBox[] = resolved.panes;
  let want = ids;
  for (const s of resolved.scrollers ?? []) {
    if (!s.paneIds.length || !s.paneIds.every((id) => want.includes(id))) continue;
    const members = new Set(s.paneIds);
    boxes = [...boxes.filter((b) => !members.has(b.id)), { id: s.id, rect: s.rect }];
    want = [...want.filter((id) => !members.has(id)), s.id];
  }
  return extentAlong(boxes, want, axis);
}
