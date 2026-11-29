/**
 * A curated page's layouts, pure: Single view's one pane, Split view's from the person's own or the design, the opened
 * panes after the views, and the views settled so none folds into a tab group (page/engine.ts).
 */
import { copyIn } from "../state/ingress";
import * as core from "../layout/engine";
import { toLayout } from "../layout/build";
import { hiddenOf } from "../layout/fit/overlay";
import type {
  Edge,
  Layout,
  LayoutContext,
  LayoutNode,
  NodeId,
  ObjectRef,
  PaneNode,
  ViewState,
} from "../layout/types";
import { viewOf, type ItemId, type PageBase } from "./definition";
import type { Snapshot } from "../state/commit/outcome";
import type { Placed } from "../actions/layout-policy";

export const unzoomed = core.tree.unzoom;

/** Panes the person opened by following links: every pane that isn't one of the page's views. */
export const openedPanes = (panes: PaneNode[]) => panes.filter((p) => !p.role);

/** Opened panes go after the whole layout, so they stay one region at the right. */
export function placeAfterArrangement(layout: Layout): core.Placement {
  const root = layout.root;
  return { target: root.type === "row" ? root.children.at(-1)!.id : root.id, edge: "right" };
}

/** What the page binds `item` to, copied: the app may cache its refs, and what Jali keeps is its own. */
const bound = (p: PageBase, item: ItemId) => copyIn(p.bind(item));

/** Every view shows `item`; opened panes keep what they show. */
export function rebind(layout: Layout, p: PageBase, item: ItemId): Layout {
  const refs = bound(p, item);
  const root = core.tree.map(layout.root, (n) =>
    n.type === "pane" && n.role && refs[n.role] ? { ...n, ref: refs[n.role]! } : n,
  );
  return root === layout.root ? layout : { ...layout, root };
}

/** The layout without opened panes (what is saved, and what another item starts from). */
export function withoutOpened(layout: Layout, ctx: LayoutContext): Layout {
  let next = layout,
    view: ViewState = { focusHistory: [] };
  for (const o of openedPanes(core.tree.panes(layout.root)))
    ({ layout: next, view } = core.close(next, view, o.id, ctx));
  return next;
}

/** A saved layout is usable if it still holds every view exactly once. */
function usable(layout: Layout | null, p: PageBase): layout is Layout {
  if (!layout) return false;
  const views = core.tree.panes(layout.root).flatMap((n) => (n.role ? [n.role] : []));
  return views.length === p.roles.length && p.roles.every((v) => views.includes(v.id));
}

/** Single mode: one pane, the chosen view. */
export function single(p: PageBase, item: ItemId, tab: string, ctx: LayoutContext): Placed {
  const r = viewOf(p, tab) ?? viewOf(p, p.home)!;
  const view: ViewState = { focused: r.id, focusHistory: [r.id] };
  const node: PaneNode = {
    id: r.id,
    type: "pane",
    size: { weight: 1 },
    ref: bound(p, item)[r.id]!,
    role: r.id,
    priority: r.priority,
  };
  return { layout: core.resetLayout({ version: 1, root: node }, view, ctx), view };
}

/** Put a view on screen and focus it: shown from hidden (its own place), or its tab chosen if it is behind another. */
function onScreen(layout: Layout, view: ViewState, viewId: NodeId, ctx: LayoutContext): Placed {
  if (layout.overlay?.hidden?.includes(viewId)) {
    const r = core.show(layout, view, viewId, ctx);
    if (r.ok) return r;
  }
  return { layout: core.reveal(layout, viewId, ctx), view: core.focus(view, viewId, ctx) };
}

/** Split view: the person's own layout (with or without the opened panes it had), else the design. */
export function splitView(
  x: Snapshot,
  p: PageBase,
  item: ItemId,
  tab: string,
  keepOpened: boolean,
): Placed {
  const { ctx } = x;
  const saved = x.s.prefs.split;
  let layout = usable(saved, p)
    ? rebind(keepOpened ? saved : withoutOpened(saved, ctx), p, item)
    : toLayout(p.build(item));
  // Coming from the home view (Overview), its sections are the panes now: focus the first one rather than adding it.
  const hidden = layout.overlay?.hidden ?? [];
  const focus =
    tab === p.home && hidden.includes(tab)
      ? (p.roles.find((r) => !hidden.includes(r.id))?.id ?? tab)
      : tab;
  const view: ViewState = { focused: focus, focusHistory: [focus] };
  layout = core.refit(layout, view, ctx);
  return onScreen(layout, view, focus, ctx);
}

/** Reopen opened panes after the layout; focus stays on `tab`. */
export function reopen(
  { layout, view }: Placed,
  refs: ObjectRef[],
  tab: NodeId,
  ctx: LayoutContext,
): Placed {
  for (const ref of refs)
    ({ layout, view } = core.open(
      layout,
      view,
      tab,
      "right",
      ref,
      ctx,
      false,
      placeAfterArrangement(layout),
    ));
  return { layout, view: core.focus(view, tab, ctx) };
}

/**
 * Curated pages: a view never folds into a tab group because of something placed (that would repeat page tabs
 * inside a pane). When placing a view leaves views folded that were not before, the least recently used views
 * (never `keep` or the focused one; supporting before primary) go back to the page tabs until none is folded. A view
 * that frees enough room on its own goes first. Pure.
 */
export function settleViews(
  before: Layout,
  placed: Placed,
  keep: readonly NodeId[],
  ctx: LayoutContext,
): Placed & { sent: NodeId[] } {
  const viewIdOf = (l: Layout, id: NodeId) =>
    (core.tree.find(l.root, id) as PaneNode | undefined)?.role;
  const stacked = (l: Layout, v: ViewState) =>
    new Set(
      core
        .resolve(l, v, ctx)
        .stacks.filter((g) => g.kind === "fold")
        .flatMap((g) => g.paneIds.filter((id) => id !== g.homeId)),
    );
  const was = stacked(before, placed.view);
  const fresh = (l: Layout, v: ViewState) =>
    [...stacked(l, v)].filter((id) => !was.has(id) && viewIdOf(l, id));
  let { layout, view } = placed;
  const sent: NodeId[] = [];
  while (fresh(layout, view).length) {
    const boxes = core.resolve(layout, view, ctx).panes;
    const recency = (id: NodeId) => {
      const i = view.focusHistory.indexOf(id);
      return i < 0 ? Infinity : i;
    };
    const at = (id: NodeId) => boxes.findIndex((b) => b.id === id);
    const candidates = boxes
      .filter(
        (b) =>
          b.hidden !== "off" &&
          viewIdOf(layout, b.id) &&
          !keep.includes(b.id) &&
          b.id !== view.focused,
      )
      .map((b) => core.tree.find(layout.root, b.id) as PaneNode)
      .sort(
        (a, b) =>
          Number(a.priority === "primary") - Number(b.priority === "primary") ||
          recency(b.id) - recency(a.id) ||
          at(b.id) - at(a.id),
      );
    const hidden = candidates
      .map((c) => ({ c, r: core.hide(layout, view, c.id, ctx) }))
      .filter((h) => h.r.ok);
    const tier = hidden.filter((h) => h.c.priority === hidden[0]?.c.priority);
    const pick = tier.find((h) => h.r.ok && !fresh(h.r.layout, h.r.view).length) ?? tier[0];
    if (!pick || !pick.r.ok) break;
    ({ layout, view } = pick.r);
    sent.push(pick.c.id);
  }
  return { layout, view, sent };
}

/** Put `viewId` at `zone` of `target`, then settle the views. Pure: the ⌥ preview and the commit both run it. */
export function placeView(
  layout: Layout,
  view: ViewState,
  viewId: string,
  target: NodeId,
  zone: Edge | "centre",
  ctx: LayoutContext,
) {
  const d = core.drop(layout, view, viewId, target, zone, "tab", ctx);
  if (d.layout === layout) return null;
  const settled = settleViews(
    layout,
    { layout: d.layout, view: core.focus(d.view, viewId, ctx) },
    [viewId, target],
    ctx,
  );
  return { ...settled, view: core.focus(settled.view, viewId, ctx) };
}

/** The view ⌥-click puts another beside: the focused pane if it is on screen, else the view in use on screen. */
export function besideTarget(
  layout: Layout,
  view: ViewState,
  ctx: LayoutContext,
): NodeId | undefined {
  const boxes = core.resolve(layout, view, ctx).panes;
  const shown = (id?: NodeId) => !!id && boxes.some((b) => b.id === id && !b.hidden);
  return (
    [view.focused, ...view.focusHistory].find(shown) ??
    boxes.find((b) => !b.hidden && (core.tree.find(layout.root, b.id) as PaneNode).role)?.id
  );
}

/** `placed` with a view in front: as it is, or with a view behind another pane's tab brought forward and focused.
 *  Undefined when no view can be. */
export function viewInFront(ctx: LayoutContext, placed: Placed): Placed | undefined {
  const inFront = ({ layout, view }: Placed) => {
    const isView = (id: NodeId) => (core.tree.find(layout.root, id) as PaneNode | undefined)?.role;
    return core.resolve(layout, view, ctx).panes.some((b) => !b.hidden && isView(b.id));
  };
  if (inFront(placed)) return placed;
  const { layout } = placed;
  const behind = core.tree
    .panes(layout.root)
    .find((p) => p.role && !hiddenOf(layout).includes(p.id));
  if (!behind) return undefined;
  const brought = {
    layout: core.reveal(layout, behind.id, ctx),
    view: core.focus(placed.view, behind.id, ctx),
  };
  return inFront(brought) ? brought : undefined;
}

/**
 * A pane opened from one of a curated page's views goes with the opened panes, after the page's views. With an `edge`
 * (a tree side), it opens on that side of the opened panes' last part; the first opened pane starts them after the
 * views whatever the edge, so the views never share a column with an opened pane.
 */
export function openedPlace(layout: Layout, after: core.Placement, edge?: Edge): core.Placement {
  if (!edge) return after;
  const target = core.tree.find(layout.root, after.target);
  const hasView = (n: LayoutNode): boolean =>
    n.type === "pane" ? !!n.role : n.children.some(hasView);
  return target && !hasView(target) ? { target: after.target, edge } : after;
}
