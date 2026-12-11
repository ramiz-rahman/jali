/**
 * Undo of a close: the closed panes go back into the layout as it is now, never by putting back the layout from
 * before. Each pane returns to its slot (the same container, at its place, with its size) when that container is still
 * there; failing that, beside the nearest neighbour it had, level by level outwards; failing that, at the end. What
 * happened since (panes opened, pins, resizes, moves) stays.
 */
import type {
  Layout,
  LayoutContext,
  LayoutNode,
  NodeId,
  PaneNode,
  SlotLevel,
  SplitNode,
  StackNode,
  UndoEntry,
  ViewState,
} from "../types";
import { clone, find, nodes, panes, parent, replace, unzoom } from "../tree/tree";
import { sameSize, sizeFrom } from "../tree/size";
import { intoStack } from "../tree/insert";
import { sameRef } from "./ref";
import { hiddenOf, overlayOf, withOverlay, withTuck } from "../fit/overlay";
import { fitLayout } from "../fit/refit";
import { focus } from "./focus";
import { reveal } from "./active-tab";

type Closed = Extract<UndoEntry, { closed: unknown }>;
type Neighbour = SlotLevel["before"][number];

/** One undo of a close at work: the layout it puts the panes back into, and what it has given out so far. */
interface Putting {
  next: Layout;
  /** Every id in the layout or given by this undo. */
  taken: Set<NodeId>;
  /** Each closed pane's id to the one it has now. */
  ids: Record<NodeId, NodeId>;
  /** Each pane's own size in its own container, for when that container is made again around it. */
  own: Map<NodeId, SlotLevel>;
  /** Nodes wrapped in a new split or tab group for a pane to go beside them: sized once the close's sizes are back. */
  wrapped: NodeId[];
}

const at = (r: Putting, id: NodeId) => find(r.next.root, id);
const idOf = (r: Putting, n: NodeId) => r.ids[n] ?? n;
const paneAt = (r: Putting, id: NodeId) => {
  const n = at(r, id);
  return n?.type === "pane" ? n : undefined;
};

/** One reservation for every id this undo gives, panes and the containers it makes again alike. */
function reserve(r: Putting, prefix: string): NodeId {
  let i = 1;
  while (r.taken.has(`${prefix}-${i}`)) i++;
  r.taken.add(`${prefix}-${i}`);
  return `${prefix}-${i}`;
}

/**
 * Every pane's id first: its own unless a node (a pane, or a container) took it meanwhile, so the batch's references
 * to each other (neighbours, links, tucks) follow it, and never reach the node that took it. Keyed by pane id, so
 * without a prototype ("toString" is a pane id like any other).
 */
function putting(next: Layout, entry: Closed): Putting {
  const r: Putting = {
    next,
    taken: new Set(nodes(next.root).map((n) => n.id)),
    ids: Object.create(null),
    own: new Map(),
    wrapped: [],
  };
  const fresh: Closed["closed"] = [];
  for (const c of entry.closed) {
    if (r.taken.has(c.pane.id)) fresh.push(c);
    else {
      r.taken.add(c.pane.id);
      r.ids[c.pane.id] = c.pane.id;
    }
  }
  for (const c of fresh) r.ids[c.pane.id] = reserve(r, "pane");
  return r;
}

/** The container `level` names, made again around `node`, with node's size: `id` again unless that is taken. */
function remade(
  r: Putting,
  node: LayoutNode,
  children: LayoutNode[],
  level: SlotLevel,
): LayoutNode {
  // The node's size, whether the person sized it and its reset were along the container's axis (a close that folded
  // the container into it gave it the container's): they are the container's again, as a split made beside does.
  const shared = {
    size: clone(node.size),
    ...(node.userSized ? { userSized: true } : {}),
    ...(node.base ? { base: clone(node.base) } : {}),
  };
  delete node.base;
  const made = r.taken.has(level.parent)
    ? reserve(r, level.type === "stack" ? "stack" : "split")
    : level.parent;
  r.taken.add(made);
  return level.type === "stack"
    ? {
        id: made,
        type: "stack",
        ...shared,
        children: [node as PaneNode],
        active: node.id,
        origin: "user",
      }
    : {
        id: made,
        type: level.type,
        ...shared,
        children,
        ...(level.scroll && { scroll: level.scroll }),
      };
}

/** `node` and `pane` in a new container in node's place. */
function wrap(
  r: Putting,
  node: LayoutNode,
  pane: PaneNode,
  level: SlotLevel,
  after: boolean,
): void {
  const container = remade(r, node, after ? [node, pane] : [pane, node], level);
  const mine = r.own.get(node.id);
  if (mine?.parent === level.parent) sizeFrom(node, mine);
  else r.wrapped.push(node.id);
  r.next.root = replace(r.next.root, node.id, container);
  const stack = at(r, container.id);
  if (stack?.type === "stack") intoStack(stack, pane, after ? 1 : 0, level.active);
}

/** Back in its own container, at its place, when that container is still there. */
function intoOwn(r: Putting, pane: PaneNode, level: SlotLevel): boolean {
  const container = at(r, level.parent);
  if (container?.type !== level.type) return false;
  if (container.type === "stack") intoStack(container, pane, level.index, level.active);
  else container.children.splice(level.index, 0, pane);
  return true;
}

/** The node beside neighbour `a` the pane goes next to: a tab joins its neighbour pane; anything else goes beside the
 *  neighbour, or the pane nearest it in there. Never beside a pane hidden since (a curated page's view, back in its
 *  tabs): it has no slot to share. */
function neighbourOf(r: Putting, level: SlotLevel, a: Neighbour): LayoutNode | undefined {
  const tab = level.type === "stack";
  const target = tab ? at(r, idOf(r, a.pane)) : (at(r, idOf(r, a.id)) ?? at(r, idOf(r, a.pane)));
  if (!target || hiddenOf(r.next).includes(target.id) || (tab && target.type !== "pane"))
    return undefined;
  return target;
}

/**
 * The container a pane at `level` joins as it is: one of the level's own kind. A row that scrolls and a plain row are
 * not the same container: a pane of a strip the close took apart goes back into a strip made again around its
 * neighbour, not into the plain row the neighbour was left in.
 */
const sameKind = (
  container: SplitNode | StackNode | undefined,
  level: SlotLevel,
): container is SplitNode =>
  !!container &&
  container.type === level.type &&
  container.type !== "stack" &&
  (container.type !== "row" || !!container.scroll === !!level.scroll);

/** Beside the neighbour `target`: in its tab group, in its container, or in a new container around it. */
function beside(
  r: Putting,
  pane: PaneNode,
  level: SlotLevel,
  target: LayoutNode,
  after: boolean,
): void {
  const group = parent(r.next.root, target.id);
  if (group?.type === "stack" && level.type === "stack") {
    intoStack(group, pane, group.children.indexOf(target as PaneNode) + +after, level.active);
    return;
  }
  const near = group?.type === "stack" ? group : target;
  const container = parent(r.next.root, near.id);
  if (sameKind(container, level))
    container.children.splice(container.children.indexOf(near) + +after, 0, pane);
  else wrap(r, near, pane, level, after);
}

/** Beside the nearest neighbour it had at `level`, when one is still there. */
function besideNeighbour(r: Putting, pane: PaneNode, level: SlotLevel): boolean {
  const neighbours = [
    ...level.before.map((n) => ({ ...n, after: true })),
    ...level.after.map((n) => ({ ...n, after: false })),
  ];
  for (const a of neighbours) {
    const target = neighbourOf(r, level, a);
    if (!target) continue;
    beside(r, pane, level, target, a.after);
    return true;
  }
  return false;
}

/** At the end in reading order: the last child of a row at the root, else beside the whole layout. */
function atEnd(r: Putting, pane: PaneNode): void {
  sizeFrom(pane, { size: { weight: 1 } });
  if (r.next.root.type === "row") {
    r.next.root.children.push(pane);
    return;
  }
  const row = reserve(r, "split");
  wrap(
    r,
    r.next.root,
    pane,
    { parent: row, type: "row", index: 0, size: pane.size, before: [], after: [] },
    true,
  );
}

/** Its slot level by level outwards, failing that, the end. */
function place(r: Putting, pane: PaneNode, slot: readonly SlotLevel[]): void {
  for (const level of slot) {
    if (level.type !== "stack") sizeFrom(pane, level);
    if (intoOwn(r, pane, level) || besideNeighbour(r, pane, level)) return;
  }
  atEnd(r, pane);
}

/** At most one follower per source and kind (layout/ops/follow.ts). */
const followed = (r: Putting, source: NodeId, p: PaneNode) =>
  panes(r.next.root).some(
    (o) => o !== p && o.follows && o.linkedTo === source && o.ref.kind === p.ref.kind,
  );

/** Its source: put back with it, or still showing what it showed. */
function relink(r: Putting, pane: PaneNode, c: Closed["closed"][number]): void {
  const to = pane.linkedTo && idOf(r, pane.linkedTo);
  const source = to ? paneAt(r, to) : undefined;
  if (to && source && to !== pane.id && (to !== pane.linkedTo || sameRef(source.ref, c.source))) {
    pane.linkedTo = to;
    if (followed(r, to, pane)) delete pane.follows;
    return;
  }
  delete pane.linkedTo;
  delete pane.follows;
}

/** The panes the close unlinked from it, while nothing linked them elsewhere since. */
function followersBack(r: Putting, pane: PaneNode, c: Closed["closed"][number], back: NodeId[]) {
  for (const f of c.followers) {
    const p = paneAt(r, f.id);
    if (!p || p.linkedTo || back.includes(p.id) || !sameRef(p.ref, f.ref)) continue;
    p.linkedTo = pane.id;
    if (f.follows && !followed(r, pane.id, p)) p.follows = true;
  }
}

/** One size the close changed comes back, with its own reset size: the one the close left may be the collapsed split's. */
function sizeBack(r: Putting, n: LayoutNode, s: Closed["sizes"][number]): void {
  sizeFrom(n, s);
  if (s.base) n.base = clone(s.base);
  else delete n.base;
  const w = r.wrapped.indexOf(n.id);
  if (w >= 0) r.wrapped.splice(w, 1);
}

/** Sizes the close changed come back, on nodes that still have what the close left them. A node wrapped with no size
 *  to return to shares its new split as a new neighbour would. */
function sizesBack(r: Putting, entry: Closed, back: NodeId[]): void {
  for (const s of entry.sizes) {
    const n = at(r, s.id);
    if (n && !back.includes(n.id) && sameSize(n.size, s.after)) sizeBack(r, n, s);
  }
  for (const id of r.wrapped) {
    const n = at(r, id);
    if (n && !n.userSized) n.size = { weight: 1 };
  }
}

/** Tucks the close ended, while both panes are here and the pane can be tucked (not a tab, not tucked already). */
function tucksBack(r: Putting, entry: Closed): Layout {
  const o = overlayOf(r.next);
  let tucks = o.tucks;
  for (const t of entry.tucks) {
    const pane = idOf(r, t.pane),
      home = idOf(r, t.home);
    const free = !tucks.some((u) => [u.pane, u.home].includes(pane) || u.pane === home);
    if (paneAt(r, pane) && paneAt(r, home) && parent(r.next.root, pane)?.type !== "stack" && free)
      // Back in its turn among its home's tucks (replay goes by seq): at its own seq while no tuck took it since.
      tucks = tucks.some((u) => u.seq === t.seq)
        ? withTuck(tucks, pane, home)
        : [...tucks, { pane, home, seq: t.seq }].sort((a, b) => a.seq - b.seq);
  }
  return tucks !== o.tucks ? withOverlay(r.next, { ...o, tucks }) : r.next;
}

/**
 * Put the panes of a close's undo entry back into `layout` as it is now (see the header), in the order they were
 * closed, so a pane put back first can be the neighbour of the next. A pane whose id another pane took meanwhile comes
 * back under a new id (`ids` maps each closed pane's id to the one it has now). Links the close dropped and sizes it
 * changed come back only where nothing changed them since. Fits once, folding as a put back does; `focus` focuses the
 * first pane put back.
 */
export function restoreClosed(
  layout: Layout,
  view: ViewState,
  entry: Extract<UndoEntry, { closed: unknown }>,
  ctx: LayoutContext,
  focusFirst = false,
): { layout: Layout; view: ViewState; ids: Record<NodeId, NodeId> } {
  const r = putting(clone(layout), entry);
  for (const c of entry.closed) {
    const pane = { ...clone(c.pane), id: idOf(r, c.pane.id) };
    const first = c.slot[0];
    if (first && first.type !== "stack") r.own.set(pane.id, first);
    place(r, pane, c.slot);
  }
  const back = Object.values(r.ids);
  for (const c of entry.closed) {
    const pane = paneAt(r, r.ids[c.pane.id]!)!;
    relink(r, pane, c);
    followersBack(r, pane, c, back);
  }
  sizesBack(r, entry, back);
  const restored = tucksBack(r, entry);
  const first = back[0];
  const nextView = focusFirst && first ? focus(unzoom(view), first, ctx) : unzoom(view);
  const fitted = fitLayout(restored, nextView, ctx, { mode: "fold" });
  return {
    // The focused pane is shown: a tab put back behind another, or one that took back its place in front of it, has its
    // tab chosen, as focus does.
    layout: nextView.focused ? reveal(fitted, nextView.focused, ctx) : fitted,
    view: nextView,
    ids: r.ids,
  };
}
