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
  const { fit } = ctx;
  const original = find(layout.root, target);
  if (original?.type !== "pane") throw new Error(`Unknown source pane: ${target}`);
  if (!Object.hasOwn(fit.kinds, ref.kind)) throw new Error(`Unknown pane kind: ${ref.kind}`);
  // A plain link reuses the source's earlier plain link of the same kind; followers and kept panes are never reused.
  if (linked && !opts.fromSelection) {
    const existing = panes(layout.root).find(
      (p) => p.linkedTo === target && p.ref.kind === ref.kind && !p.kept && !p.follows,
    );
    if (existing) {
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
  }
  const next = clone(layout);
  const pane: PaneNode = {
    id: newId(layout.root),
    type: "pane",
    size: { weight: 1 },
    ref: clone(ref),
    ...(linked ? { linkedTo: target } : {}),
    ...(linked && opts.fromSelection ? selectionLink(layout, target, ref.kind) : {}),
  };
  pane.born =
    1 + Math.max(panes(layout.root).length, ...panes(layout.root).map((p) => p.born ?? 0));
  beside(
    next,
    place && find(next.root, place.target) ? place.target : target,
    place?.edge ?? edge,
    pane,
    // Nothing gives way for it: the panes beside keep their sizes.
    opts.yields === false,
  );
  let nextView = linked ? focus(unzoom(view), target, ctx) : focus(unzoom(view), pane.id, ctx);
  // No room, or over the cap: the fold is decided now, at open, and recorded. With no room the new pane becomes a tab
  // of its source (spec §3 "Opened as a tab: not enough room"), unless `show` folds other panes to make room for it;
  // over the cap the oldest released, unfocused pane does.
  let fitted = fitLayout(next, nextView, ctx, {
    fresh: pane.id,
    keep: [pane.id, target],
    yields: opts.yields,
    makeRoom: opts.show,
  });
  const mode: OpenResult["mode"] = fitted.overlay?.folds.includes(pane.id) ? "tab" : "beside";
  // Shown: in front of its source, which is behind it now, so focus goes with it.
  if (opts.show && mode === "tab") nextView = focus(nextView, pane.id, ctx);
  if (opts.show) fitted = reveal(fitted, pane.id, ctx);
  activate(fitted, nextView.focused!);
  return { layout: fitted, view: nextView, opened: pane.id, mode };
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
