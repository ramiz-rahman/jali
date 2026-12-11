import type {
  ClosedPane,
  Layout,
  LayoutContext,
  LayoutNode,
  NodeId,
  PaneNode,
  Size,
  SplitNode,
  SizeChange,
  SlotLevel,
  CloseUndo,
  ViewState,
} from "../types";
import {
  activate,
  clone,
  find,
  isSplit,
  nodes,
  panes,
  parent,
  remove,
  unzoom,
  noFocus,
} from "../tree/tree";
import { combined, sameSize, sizeFrom } from "../tree/size";
import { focus } from "./focus";
import { reveal } from "./active-tab";
import { fitLayout } from "../fit/refit";
import { resolve } from "../fit/resolve";
import { forget, overlayOf } from "../fit/overlay";
import { extentIn } from "../geometry/extent";
function cleanLinks(layout: Layout): void {
  const ids = new Set(panes(layout.root).map((p) => p.id));
  for (const pane of panes(layout.root))
    if (pane.linkedTo && !ids.has(pane.linkedTo)) {
      delete pane.linkedTo;
      delete pane.follows;
    }
}

/** Where `id` is in `layout`, level by level from its own container out (types.ts, `SlotLevel`). */
function captureSlot(layout: Layout, id: NodeId): SlotLevel[] {
  const levels: SlotLevel[] = [];
  for (
    let child = find(layout.root, id), group = parent(layout.root, id);
    child && group;
    child = group, group = parent(layout.root, group.id)
  ) {
    const at = group.children.indexOf(child as never);
    // A neighbour, and the pane in it nearest the closed pane.
    const near = (n: LayoutNode, last: boolean) => ({
      id: n.id,
      pane: panes(n).at(last ? -1 : 0)!.id,
    });
    levels.push({
      parent: group.id,
      type: group.type,
      index: at,
      size: clone(child.size),
      userSized: child.userSized,
      before: group.children
        .slice(0, at)
        .reverse()
        .map((n) => near(n, true)),
      after: group.children.slice(at + 1).map((n) => near(n, false)),
      active: group.type === "stack" && group.active === child.id,
      scroll: group.type === "row" ? group.scroll : undefined,
    });
  }
  return levels;
}

/** The record of closing `targets` from `before`, leaving `after`: each pane as it was and where, the panes linked to
 *  it, and the sizes the close changed on nodes that stayed. Undefined when nothing closed. */
function record(
  kind: "close" | "closeOthers",
  before: Layout,
  after: Layout,
  targets: readonly NodeId[],
): CloseUndo | undefined {
  const left = new Map(nodes(after.root).map((n) => [n.id, n]));
  const pane = (id?: NodeId) => panes(before.root).find((p) => p.id === id);
  const closed: ClosedPane[] = targets.map((id) => ({
    pane: clone(pane(id)!),
    slot: captureSlot(before, id),
    source: clone(pane(pane(id)!.linkedTo)?.ref),
    followers: panes(before.root)
      .filter((p) => p.linkedTo === id && left.has(p.id))
      .map((p) => ({ id: p.id, ref: clone(p.ref), follows: p.follows })),
  }));
  const sizes: SizeChange[] = [];
  for (const n of nodes(before.root)) {
    const now = left.get(n.id);
    // A split folded into its last child changes the child's size, whether the person sized it and its reset, any of
    // them alone (a reset pane of weight 1 in a split of weight 1 keeps its size and loses the rest).
    const same = (a?: Size, b?: Size) => (a && b ? sameSize(a, b) : a === b);
    if (
      now &&
      (!sameSize(now.size, n.size) || !now.userSized !== !n.userSized || !same(now.base, n.base))
    )
      sizes.push({
        id: n.id,
        size: clone(n.size),
        userSized: n.userSized,
        base: clone(n.base),
        after: clone(now.size),
      });
  }
  const tucks = (before.overlay?.tucks ?? []).filter(
    (t) => targets.includes(t.pane) || targets.includes(t.home),
  );
  return closed.length ? { kind, closed, sizes, tucks: clone(tucks) } : undefined;
}

/**
 * Remove one pane from an owned draft: its space goes to its opener, else the next sibling, else the previous. With
 * `keepSizes`, no sibling's size changes: the others share the room as their sizes say.
 */
function removeOne(next: Layout, target: NodeId, ctx: LayoutContext, keepSizes: boolean): void {
  const victim = find(next.root, target);
  if (victim?.type !== "pane") return;
  const container = parent(next.root, target);
  if (container && isSplit(container) && !keepSizes) giveSpace(next, container, victim, ctx);
  next.root = remove(next.root, target)!;
  forget(next, [target]);
}

/** The closed pane's space goes to its opener, else the next sibling, else the previous; the other siblings nobody
 *  sized share the rest again. */
function giveSpace(next: Layout, container: SplitNode, victim: PaneNode, ctx: LayoutContext): void {
  const index = container.children.indexOf(victim);
  const opener = container.children.find((c) => c.id === victim.linkedTo);
  const recipient = opener ?? container.children[index + 1] ?? container.children[index - 1];
  if (!recipient) return;
  recipient.size = sizeAfter(next, container, recipient, victim, ctx);
  // Preserve transferred space during autobalance; balance the other undragged siblings.
  for (const sibling of container.children)
    if (sibling !== recipient && sibling !== victim && !sibling.userSized)
      sibling.size = { weight: 1 };
}

/** The recipient's size with the closed pane's added: in px when one of them is in px and the other isn't. */
function sizeAfter(
  next: Layout,
  container: SplitNode,
  recipient: LayoutNode,
  victim: PaneNode,
  ctx: LayoutContext,
): Size {
  const { fit } = ctx;
  const mixed = "px" in victim.size !== "px" in recipient.size;
  if (!mixed || !fit) return combined(recipient.size, victim.size);
  const boxes = resolve(next, noFocus(), ctx);
  const extent = (n: LayoutNode) =>
    extentIn(
      boxes,
      panes(n).map((p) => p.id),
      container.type,
    );
  return { px: extent(recipient) + extent(victim) + fit.gap };
}

/**
 * Close every pane of `targets` in one change, recorded as one undo entry (`kind`). Each pane's slot is read from the
 * layout before any is removed, so an earlier removal can't change a later pane's recorded place or size. Missing
 * targets are skipped; the last pane is never closed. Without a pane closed, the same layout comes back and no entry.
 * `keepSizes`: the panes that stay keep their sizes (see `removeOne`).
 */
export function closeMany(
  layout: Layout,
  view: ViewState,
  targets: readonly NodeId[],
  ctx: LayoutContext,
  kind: "close" | "closeOthers" = "closeOthers",
  options: { keepSizes?: boolean | undefined } = {},
): { layout: Layout; view: ViewState; undo?: CloseUndo } {
  const original = panes(layout.root);
  const closing = new Set(targets.filter((t) => original.some((p) => p.id === t)));
  // The last pane stays.
  if (closing.size >= original.length) closing.delete(original.at(-1)!.id);
  if (!closing.size) return { layout, view };
  const next = clone(layout);
  for (const target of closing) removeOne(next, target, ctx, !!options.keepSizes);
  cleanLinks(next);
  const remaining = panes(next.root);
  const ids = new Set(remaining.map((p) => p.id));
  const nextView = { ...unzoom(view), focusHistory: view.focusHistory.filter((id) => ids.has(id)) };
  if (!view.focused || !ids.has(view.focused)) {
    const at = original.findIndex((p) => p.id === view.focused);
    const fallback =
      nextView.focusHistory[0] ??
      (at >= 0 ? original.slice(at + 1).find((p) => ids.has(p.id))?.id : undefined) ??
      remaining.at(-1)!.id;
    Object.assign(nextView, focus(nextView, fallback, ctx));
  }
  activate(next, nextView.focused!);
  const undo = record(kind, layout, next, [...closing]);
  const fitted = fitLayout(next, nextView, ctx);
  // A pane focus moves to is shown, as opening and undo show theirs: the fit may have folded or tucked it behind a
  // tab. Only when focus moved and something is behind a tab: a close frees room, so a pane that keeps focus stays.
  const o = overlayOf(fitted);
  const moved = nextView.focused !== view.focused && o.folds.length + o.tucks.length > 0;
  return {
    layout: moved ? reveal(fitted, nextView.focused!, ctx) : fitted,
    view: nextView,
    ...(undo ? { undo } : {}),
  };
}

export function close(layout: Layout, view: ViewState, target: string, ctx: LayoutContext) {
  const original = panes(layout.root);
  if (!original.some((p) => p.id === target) || original.length === 1) return { layout, view };
  // The closed pane's focus goes on in reading order when nothing was focused before it.
  const from =
    view.focused && original.some((p) => p.id === view.focused)
      ? view
      : { ...view, focused: target };
  return closeMany(layout, from, [target], ctx, "close");
}

export function closeOthers(layout: Layout, view: ViewState, keep: string, ctx: LayoutContext) {
  const pane = find(layout.root, keep);
  if (pane?.type !== "pane" || panes(layout.root).length === 1) return { layout, view };
  const root = clone(pane);
  delete root.linkedTo;
  delete root.follows;
  sizeFrom(root, { size: { weight: 1 } });
  const next: Layout = { version: 1, root };
  const nextView = focus({ ...unzoom(view), focusHistory: [] }, keep, ctx);
  const others = panes(layout.root).flatMap((p) => (p.id === keep ? [] : [p.id]));
  const undo = record("closeOthers", layout, next, others);
  return { layout: fitLayout(next, nextView, ctx), view: nextView, ...(undo ? { undo } : {}) };
}
