/**
 * A curated page's views (page/engine.ts): a tab's state, a click on it, a view dropped from the tabs or put beside
 * with ⌥-click (and its preview), and a link to an object that is already one of the views.
 */
import * as core from "../layout/engine";
import { endSide, treeSide } from "../layout/geometry/direction";
import type { Edge, Layout, NodeId, Rect, ViewState } from "../layout/types";
import { viewOf, type BesidePreview } from "./definition";
import { isChange, refuse, type Outcome, type Snapshot } from "../state/commit/outcome";
import { say } from "../state/messages";
import type { PageState } from "../state/types";
import type { Model } from "../state/model";
import { refusalOf, type ControlUse, type Step } from "../actions/step";
import { unzoomed, single, splitView, placeView, besideTarget } from "./layouts";
import { label, needPage } from "./state";
import { setMode } from "./modes";

/**
 * A page tab's state, for its view `viewId`. Single view: the one on screen is `"focused"`, the rest `"off"`. Split view:
 * the view of the focused pane is `"focused"`, a view on screen `"shown"`, one the page hides `"off"`, and one behind
 * another (a tab, or a maximised pane) `"behind"`.
 */
export function pageTabState(
  m: Pick<Model, "pane" | "visible" | "off">,
  page: PageState,
  focused: NodeId | undefined,
  viewId: string,
): "focused" | "shown" | "off" | "behind" {
  if (page.mode !== "split") return viewId === page.tab ? "focused" : "off";
  if (m.pane(focused)?.role === viewId) return "focused";
  return m.visible.includes(viewId) ? "shown" : m.off.includes(viewId) ? "off" : "behind";
}

/** The view the person is working in, on screen: where a tab click puts another view. */
function slotFor({ s, m }: Snapshot): NodeId | undefined {
  return [s.view.focused, ...s.view.focusHistory, ...m.visible].find(
    (id) => m.pane(id)?.role && m.visible.includes(id!),
  );
}

/**
 * A tab click never reshapes the layout (layout stability, state/commit/policy.ts). Single: that view replaces the one shown.
 * Split view: on screen, it is focused; behind another tab, its tab is chosen; off screen, it takes the place of the
 * view you're in, at exactly that size, and that view goes back to the tabs. Placing a view beside is a drag or ⌥-click.
 */
export const showView: Step<[string]> = {
  check: (x, viewId) =>
    needPage(x) ?? (viewOf(x.env.page!, viewId) ? undefined : refuse("not-found")),
  run: (x, viewId) => openTab(x, viewId),
};

function openTab(x: Snapshot, viewId: string): Outcome {
  const p = x.env.page!,
    r = x.s.page!;
  const patch = { page: { ...r, tab: viewId } };
  if (r.mode === "single") {
    if (r.tab === viewId) return null;
    const { layout, view } = single(p, r.item, viewId, x.ctx);
    return {
      op: "page",
      layout,
      view,
      msg: say(x).viewing(label(p, viewId)),
      patch: { ...patch, peekSource: undefined },
    };
  }
  const view = unzoomed(x.s.view);
  if (!x.m.pane(viewId)) return refuse("not-found");
  if (x.m.visible.includes(viewId))
    return { op: "focus", view: core.focus(view, viewId, x.ctx), patch, focusDom: viewId };
  if (!x.m.off.includes(viewId))
    return {
      op: "reveal",
      layout: core.reveal(x.s.layout, viewId, x.ctx),
      view: core.focus(view, viewId, x.ctx),
      msg: say(x).viewing(label(p, viewId)),
      patch,
      focusDom: viewId,
    };
  const slot = slotFor(x);
  // One view is always on screen (closing): a tab click never succeeds without doing something.
  if (!slot) return refuse("blocked");
  const rep = core.replace(x.s.layout, view, slot, viewId, x.ctx);
  return {
    op: "page",
    layout: rep.layout,
    view: rep.view,
    patch,
    focusDom: viewId,
    msg: rep.reshaped
      ? say(x).replacedNeedsRoom(label(p, viewId), label(p, slot))
      : say(x).replaced(label(p, viewId), label(p, slot)),
    ...(rep.reshaped ? { geometry: "reshape" as const } : {}),
  };
}

/** What ⌥-click on a tab does, as layouts: where it starts (from Single, the split layout setMode shows), the
 *  view it goes beside, and the result. One function for the preview and the commit, so they cannot drift. */
function beside(x: Snapshot, viewId: string) {
  const p = x.env.page,
    r = x.s.page;
  if (!p || !r || !viewOf(p, viewId)) return undefined;
  const base =
    r.mode === "single"
      ? splitView(x, p, r.item, r.tab, true)
      : { layout: x.s.layout, view: unzoomed(x.s.view) };
  const target = besideTarget(base.layout, base.view, x.ctx);
  if (!target || target === viewId) return undefined;
  const placed = placeView(base.layout, base.view, viewId, target, "right", x.ctx);
  return placed ? { base, target, placed } : undefined;
}

/** Where ⌥-click would put a view, and what else moves: the very placement the commit runs, and nothing where the
 *  commit is refused (its check and controls: `showViewBeside`). Pure. */
export function besidePreview(x: Snapshot, viewId: string): BesidePreview | undefined {
  if (refusalOf(x, showViewBeside, [viewId])) return undefined;
  const b = beside(x, viewId);
  if (!b) return undefined;
  const shown = (l: Layout, v: ViewState) =>
    new Map(
      core
        .resolve(l, v, x.ctx)
        .panes.filter((p) => !p.hidden)
        .map((p) => [p.id, p.rect]),
    );
  const now = shown(x.s.layout, unzoomed(x.s.view)),
    next = shown(b.placed.layout, b.placed.view);
  const incoming = next.get(viewId);
  if (!incoming) return undefined;
  const same = (a: Rect, c: Rect) =>
    [a.x - c.x, a.y - c.y, a.width - c.width, a.height - c.height].every((d) => Math.abs(d) < 0.5);
  const moved = [...next]
    .filter(([id, rect]) => id !== viewId && !(now.has(id) && same(now.get(id)!, rect)))
    .map(([id, rect]) => ({ id, rect }));
  return { incoming, moved, leaving: [...now.keys()].filter((id) => !next.has(id)) };
}

/**
 * A view coming in as a new pane needs `open` from the pane it is placed by (it is opened from there). Worked out on
 * the page as it is: from Single view no other view is on screen, so every view comes in, even one Split view's design
 * would show once the mode switches. The switch (`setMode`) is part of the placement, never a way past this.
 */
function placing(
  { s, m }: Snapshot,
  viewId: string,
  target: NodeId | undefined,
): readonly ControlUse[] {
  if (!s.page || !target || viewId === target) return [];
  return s.page.mode === "single" || m.off.includes(viewId) || !m.pane(viewId)
    ? [["open", target]]
    : [];
}

/** A view of this page, while it is open. */
const viewCheck = (x: Snapshot, viewId: string) =>
  needPage(x) ?? (viewOf(x.env.page!, viewId) ? undefined : refuse("not-found"));

/** A view of this page placed by `target`: never by itself, which places nothing (and switches no mode). */
const placeCheck = (x: Snapshot, viewId: string, target: NodeId | undefined) =>
  viewCheck(x, viewId) ?? (viewId === target ? refuse("nothing-to-do") : undefined);

/** Drop a view from the tabs onto a pane's edge, a side of the screen (or centre: as a tab of its group). From Single,
 *  this switches to Split view first: dragging a tab out is asking for two views at once. Room is made by sending the
 *  least recently used views back to the tabs (settleViews), never by folding views into tab groups. */
export const placeTab: Step<[string, NodeId, Edge | "centre"]> = {
  check: (x, viewId, target) => placeCheck(x, viewId, target),
  control: (x, viewId, target) => placing(x, viewId, target),
  run: (x, viewId, target, zone) => place(x, viewId, target, zone),
};

function place(x: Snapshot, viewId: string, target: NodeId, zone: Edge | "centre"): Outcome {
  const p = x.env.page!,
    r = x.s.page!;
  const at = (y: Snapshot): Outcome => {
    if (viewId === target || !y.m.pane(target)) return openTab(y, viewId);
    const d = placeView(y.s.layout, y.s.view, viewId, target, treeSide(zone, y.ctx.dir), y.ctx);
    if (!d) return openTab(y, viewId);
    const said =
      zone === "centre"
        ? say(x).addedToTabsOf(label(p, viewId), y.m.title(target))
        : say(x).placed(label(p, viewId), zone, y.m.title(target));
    return {
      op: "drop",
      layout: d.layout,
      view: d.view,
      ...(y.s.page ? { patch: { page: { ...y.s.page, tab: viewId } } } : {}),
      focusDom: viewId,
      msg: d.sent.length
        ? say(x).both(said, say(x).sentToTabs(d.sent.map((id) => label(p, id))))
        : said,
    };
  };
  return r.mode === "single" ? [setMode(x, "split"), at] : at(x);
}

/** The pane ⌥-click on a view's tab places it beside: in Split view the one in front, in Single view the one view on
 *  screen (from which Split view's own target is worked out once the mode switches). */
const besideFrom = (x: Snapshot): NodeId | undefined =>
  x.s.page?.mode === "single"
    ? x.s.view.focused
    : (besideTarget(x.s.layout, unzoomed(x.s.view), x.ctx) ?? x.s.page?.tab);

/** ⌥-click a tab: that view beside the one you're in (the same placement besidePreview shows). */
export const showViewBeside: Step<[string]> = {
  check: (x, viewId) => placeCheck(x, viewId, besideFrom(x)),
  control: (x, viewId) => placing(x, viewId, besideFrom(x)),
  run(x, viewId) {
    const r = x.s.page!;
    const target = (y: Snapshot) =>
      besideTarget(y.s.layout, unzoomed(y.s.view), y.ctx) ?? y.s.page?.tab ?? r.tab;
    if (r.mode === "single")
      return [
        setMode(x, "split"),
        (y: Snapshot) => place(y, viewId, target(y), endSide(y.ctx.dir)),
      ];
    return place(x, viewId, target(x), endSide(x.ctx.dir));
  },
};

/** Resolve one step of an outcome that may be a function of the snapshot. */
const apply1 = (o: Outcome, y: Snapshot): Outcome =>
  typeof o === "function" ? apply1(o(y), y) : o;

/**
 * A link to an object that is already a view on this page goes to that view instead of opening it again: focused if on
 * screen, its tab chosen if behind another. Off screen, it is placed beside the pane the link is in: following a link
 * never takes away the pane you followed it from.
 */
export function goToView(x: Snapshot, viewId: string, from?: NodeId): Outcome {
  const p = x.env.page;
  if (!p) return null;
  if (from && x.m.off.includes(viewId) && x.m.visible.includes(from)) {
    const t = label(p, viewId);
    const prefix = (o: Outcome): Outcome =>
      isChange(o) && o.msg ? { ...o, msg: say(x).both(say(x).alreadyView(t), o.msg) } : o;
    return (y: Snapshot) => prefix(apply1(place(y, viewId, from, endSide(y.ctx.dir)), y));
  }
  const o = openTab(x, viewId);
  if (!isChange(o)) return o;
  const t = label(p, viewId);
  return {
    ...o,
    msg: o.op === "page" ? say(x).both(say(x).alreadyView(t), o.msg ?? "") : say(x).alreadyOpen(t),
  };
}
