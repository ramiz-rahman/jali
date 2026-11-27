import type { Layout, LayoutContext, LayoutNode, ResolvedLayout } from "../types";
import { clone, find, isSplit, panes, noFocus } from "../tree/tree";
import { sameSize, sizeFrom } from "../tree/size";
import { resolve } from "../fit/resolve";
import { overlayOf } from "../fit/overlay";
import { extentIn } from "../geometry/extent";
/**
 * `layout` with divider `index` of split `parentId` moved by `deltaPx`. `resolved`: `layout` resolved without focus,
 * when the caller has it already. A drag gives the one it made at pointer down, so each frame resolves only its
 * preview, not the committed layout again.
 */
export function resizeDivider(
  layout: Layout,
  parentId: string,
  index: number,
  deltaPx: number,
  ctx: LayoutContext,
  given?: ResolvedLayout,
) {
  if (!deltaPx || !Number.isFinite(deltaPx)) return layout;
  const next = clone(layout);
  const owner = find(next.root, parentId);
  if (!owner || !isSplit(owner) || !Number.isFinite(deltaPx)) return layout;
  const resolved = given ?? resolve(layout, noFocus(), ctx);
  const divider = resolved.dividers.find((d) => d.parentId === parentId && d.index === index);
  if (!divider) return layout;
  const [leftIds, rightIds] = divider.neighbours!;
  const first = owner.children.filter((c) => panes(c).some((p) => leftIds.includes(p.id)));
  const second = owner.children.filter((c) => panes(c).some((p) => rightIds.includes(p.id)));
  if (!first.length || !second.length) return layout;
  // A kind may have no minimum (`min: 0`), but a size is always above 0 (a layout with a 0 fails validation): a
  // drag stops a px short of the edge.
  const min = Math.max(divider.min, 1);
  // In a row that scrolls, the child before the divider takes the new width, in px, and the rest keep theirs: the
  // content gets longer or shorter, so nothing is taken from a neighbour.
  if (owner.type === "row" && owner.scroll === "x") {
    const value = Math.max(min, divider.value + deltaPx);
    if (Math.abs(value - divider.value) < 1e-9) return layout;
    for (const child of first) {
      child.base ??= clone(child.size);
      child.size = { px: Math.max(1, Math.round(value / first.length)) };
      child.userSized = true;
    }
    return next;
  }
  const secondExtent = extentIn(resolved, rightIds, owner.type);
  const total = divider.value + secondExtent;
  const value = Math.max(min, Math.min(divider.max, total - 1, divider.value + deltaPx));
  if (Math.abs(value - divider.value) < 1e-9) return layout;
  // Dragged sizes are stored as proportions (weights in px units), never fixed px,
  // so the split still fills its space after a close, a minimise or a window resize. Every sibling is
  // re-expressed in the same units from its current extent, so untouched siblings keep their share.
  const extentOf = (child: LayoutNode) =>
    extentIn(
      resolved,
      panes(child).map((p) => p.id),
      owner.type,
    );
  for (const child of owner.children) {
    if (first.includes(child) || second.includes(child)) continue;
    child.base ??= clone(child.size);
    const extent = extentOf(child);
    if (extent > 0) child.size = { weight: extent };
  }
  // A stack a tuck made shows one of its panes, and the others have no extent on screen: share its new size among
  // them by the room each has untucked, so a pane put back later comes back in proportion, not at its minimum.
  let untucked: ResolvedLayout | undefined;
  const roomOf = (child: LayoutNode) => {
    untucked ??= resolve(
      { ...layout, overlay: { ...overlayOf(layout), tucks: [] } },
      noFocus(),
      ctx,
    );
    const ids = panes(child).map((p) => p.id);
    return extentIn(untucked, ids, owner.type) || extentOf(child);
  };
  const assign = (group: LayoutNode[], pixels: number) => {
    const preferences = group.map((c) =>
      Math.max(group.length > 1 && layout.overlay?.tucks.length ? roomOf(c) : extentOf(c), 1),
    );
    const sum = preferences.reduce((a, b) => a + b, 0);
    group.forEach((node, i) => {
      node.base ??= node.userSized ? { weight: 1 } : clone(node.size);
      node.size = { weight: (pixels * preferences[i]!) / sum };
      node.userSized = true;
    });
  };
  assign(first, value);
  assign(second, total - value);
  // Re-expressed in pixels, the weights read oddly beside a preset's `weight: 1.3`: scale the ones this drag set so
  // they average 1. Proportions are unchanged (to 1e-4).
  const set = owner.children.filter(
    (c) => "weight" in c.size && (first.includes(c) || second.includes(c) || extentOf(c) > 0),
  );
  const sum = set.reduce((a, c) => a + (c.size as { weight: number }).weight, 0);
  if (sum > 0)
    for (const c of set)
      c.size = { weight: ((c.size as { weight: number }).weight * set.length) / sum };
  return next;
}
export function resetDivider(layout: Layout, parentId: string, index: number, ctx: LayoutContext) {
  const next = clone(layout),
    owner = find(next.root, parentId);
  const divider = resolve(layout, noFocus(), ctx).dividers.find(
    (d) => d.parentId === parentId && d.index === index,
  );
  const ids = divider?.neighbours?.flat();
  let changed = false;
  if (owner && isSplit(owner)) {
    const children = ids
      ? owner.children.filter((c) => panes(c).some((p) => ids.includes(p.id)))
      : index >= 0
        ? owner.children.slice(index, index + 2)
        : [];
    for (const child of children) {
      changed ||= !!child.userSized || !sameSize(child.size, child.base ?? { weight: 1 });
      sizeFrom(child, { size: child.base ?? { weight: 1 } });
    }
    // Siblings that a drag only re-expressed as proportions (never sized by the person) return to their defaults too,
    // so the reset pair and its siblings share space in the same units again.
    for (const child of owner.children)
      if (!children.includes(child) && !child.userSized && child.base) {
        changed ||= !sameSize(child.size, child.base!);
        child.size = clone(child.base!);
      }
  }
  return changed ? next : layout;
}
