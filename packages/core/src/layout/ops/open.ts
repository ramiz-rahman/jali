import type {
  Edge,
  Layout,
  LayoutContext,
  ObjectRef,
  OpenResult,
  PaneNode,
  ViewState,
} from "../types";
import { activate, map, clone, find, newId, noFocus, panes, unzoom } from "../tree/tree";
import { reveal } from "./active-tab";
import { resolve } from "../fit/resolve";
import { beside } from "../tree/insert";
import { focus } from "./focus";
import { fitLayout } from "../fit/refit";
import { setRef } from "./ref";
import { selectionLink } from "./follow";
/** Where a new pane goes when that is not beside its source: a designed arrangement keeps opened panes in one region. */
export interface Placement {
  target: string;
  edge: Edge;
}
/**
 * `yields: false`: no pane gives way for the new one; short of room, the new pane becomes a tab of its source.
 * `fromSelection`: `ref` is the source's selected item (a list's row). The new pane follows the selection, or, when
 * the source already has a follower of that kind, opens kept beside it (ops/follow.ts). Never reuses a pane.
 * `show`: the opened pane ends on screen (`createJali({ noRoom: "show" })`). Short of room, other panes fold to make
 * it; where even it and its source can't fit, it is the shown tab of its source's group, focused. A pane a link
 * reuses is brought to the front. Without it, the new pane folds behind its source and focus stays there.
 */
export interface OpenOptions {
  yields?: boolean;
  fromSelection?: boolean;
  show?: boolean;
  /** A pane the fit must not fold besides the opened one and its source: where focus stays (`focus: false`). */
  keep?: string;
}
export function open(
  layout: Layout,
  view: ViewState,
  target: string,
  edge: Edge,
  ref: ObjectRef,
  ctx: LayoutContext,
  linked: boolean,
  place?: Placement,
  opts: OpenOptions = {},
): OpenResult {
  const original = find(layout.root, target);
  if (original?.type !== "pane") throw new Error(`Unknown source pane: ${target}`);
  if (!Object.hasOwn(ctx.fit.kinds, ref.kind)) throw new Error(`Unknown pane kind: ${ref.kind}`);
  // A plain link reuses the source's earlier plain link of the same kind; followers and kept panes are never reused.
  const reused =
    linked && !opts.fromSelection ? reuse(layout, view, target, ref, ctx, opts) : undefined;
  if (reused) return reused;
  const next = clone(layout);
  const pane = newPane(layout, target, ref, linked, opts);
  beside(
    next,
    place && find(next.root, place.target) ? place.target : target,
    place?.edge ?? edge,
    pane,
    // Nothing gives way for it: the panes beside keep their sizes.
    opts.yields === false,
  );
  return fitOpened(next, view, target, pane.id, ctx, linked, opts);
}

/** The source's earlier plain link of `ref`'s kind, showing `ref` now, when it has one. */
function reuse(
  layout: Layout,
  view: ViewState,
  target: string,
  ref: ObjectRef,
  ctx: LayoutContext,
  opts: OpenOptions,
): OpenResult | undefined {
  const existing = panes(layout.root).find(
    (p) => p.linkedTo === target && p.ref.kind === ref.kind && !p.kept && !p.follows,
  );
  if (!existing) return undefined;
  let next = setRef(layout, view, existing.id, ref, ctx);
  const root = map(next.root, (n) =>
    n.type === "stack" && n.children.some((c) => c.id === target) && n.active !== target
      ? { ...n, active: target }
      : n,
  );
  if (root !== next.root) next = { ...next, root };
  if (opts.show) next = reveal(next, existing.id, ctx);
  // Brought to the front of the source's own group, it covers the source: focus goes with it.
  const covered =
    opts.show && resolve(next, noFocus(), ctx).panes.find((b) => b.id === target)?.hidden;
  return {
    layout: next,
    view: focus(view, covered ? existing.id : target, ctx),
    opened: existing.id,
    mode: "replaced",
  };
}

/** The pane a link (or a split) opens: linked to its source when it is a link, the youngest of the layout's. */
function newPane(
  layout: Layout,
  target: string,
  ref: ObjectRef,
  linked: boolean,
  opts: OpenOptions,
): PaneNode {
  const all = panes(layout.root);
  return {
    id: newId(layout.root),
    type: "pane",
    size: { weight: 1 },
    ref: clone(ref),
    ...(linked ? { linkedTo: target } : {}),
    ...(linked && opts.fromSelection ? selectionLink(layout, target, ref.kind) : {}),
    born: 1 + Math.max(all.length, ...all.map((p) => p.born ?? 0)),
  };
}

/**
 * No room, or over the cap: the fold is decided now, at open, and recorded. With no room the new pane becomes a tab
 * of its source (spec §3 "Opened as a tab: not enough room"), unless `show` folds other panes to make room for it;
 * over the cap the oldest released, unfocused pane does.
 */
function fitOpened(
  next: Layout,
  view: ViewState,
  target: string,
  opened: string,
  ctx: LayoutContext,
  linked: boolean,
  opts: OpenOptions,
): OpenResult {
  let nextView = focus(unzoom(view), linked ? target : opened, ctx);
  let fitted = fitLayout(next, nextView, ctx, {
    fresh: opened,
    keep: opts.keep ? [opened, target, opts.keep] : [opened, target],
    yields: opts.yields,
    makeRoom: opts.show,
  });
  let mode: OpenResult["mode"] = fitted.overlay?.folds.includes(opened) ? "tab" : "beside";
  if (opts.show) {
    fitted = reveal(fitted, opened, ctx);
    // Shown: in front of its source, which is behind it now, so focus goes with it. The fit may fold the source into
    // the new pane's group (`@auto:<opened>`) rather than the new pane into the source's: either way it is behind.
    if (
      mode !== "tab" &&
      resolve(fitted, noFocus(), ctx).panes.find((b) => b.id === target)?.hidden
    )
      mode = "tab";
    if (mode === "tab") nextView = focus(nextView, opened, ctx);
  }
  activate(fitted, nextView.focused!);
  return { layout: fitted, view: nextView, opened, mode };
}
export const openBeside = (
  layout: Layout,
  view: ViewState,
  source: string,
  ref: ObjectRef,
  ctx: LayoutContext,
  place?: Placement,
  opts?: OpenOptions,
) => open(layout, view, source, "right", ref, ctx, true, place, opts);
export const split = (
  layout: Layout,
  view: ViewState,
  target: string,
  edge: Edge,
  ref: ObjectRef,
  ctx: LayoutContext,
) => open(layout, view, target, edge, ref, ctx, false);
