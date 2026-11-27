import type { Layout, LayoutContext } from "../types";
import { find, map, noFocus } from "../tree/tree";
import { overlayOf, withOverlay } from "../fit/overlay";
import { resolve } from "../fit/resolve";

// Which tab of a stack shows. Its own module, below opening and tabs: opening reveals what it opened, and adding a tab
// to a projected stack opens a split.

export function setActiveTab(
  layout: Layout,
  stack: string,
  pane: string,
  ctx: LayoutContext,
): Layout {
  const resolved = resolve(layout, noFocus(), ctx);
  const projected = resolved.stacks.find((s) => s.id === stack && s.paneIds.includes(pane));
  if (!projected) {
    const group = find(layout.root, stack);
    if (
      group?.type !== "stack" ||
      !group.children.some((c) => c.id === pane) ||
      group.active === pane
    )
      return layout;
    return {
      ...layout,
      root: map(layout.root, (n) => (n === group ? { ...group, active: pane } : n)),
    };
  }
  if (resolved.panes.some((b) => b.id === pane && b.stackId === stack && !b.hidden)) return layout;
  const o = overlayOf(layout),
    home = projected.homeId;
  const shown = { ...o.shown, [home]: pane };
  if (pane === home) delete shown[home];
  const next = withOverlay(layout, { ...o, shown });
  const root = map(next.root, (n) =>
    n.type === "stack" && n.children.some((c) => c.id === pane) && n.active !== pane
      ? { ...n, active: pane }
      : n,
  );
  return root === next.root ? next : { ...next, root };
}
export function reveal(layout: Layout, pane: string, ctx: LayoutContext): Layout {
  const box = resolve(layout, noFocus(), ctx).panes.find((b) => b.id === pane);
  return box?.hidden && box.stackId ? setActiveTab(layout, box.stackId, pane, ctx) : layout;
}
