import type { Layout, LayoutContext, ViewState } from "../types";
import {
  allPanes,
  autos,
  choose,
  contains,
  overlayOf,
  slots,
  withOverlay,
  type Projected,
} from "./overlay";
import { extend, replay, run, type Run } from "./replay";
import { chooseFold, rankFolds } from "./priority";
import { checkContext, misfit, tooSmall } from "./context";

/** Internal operation policy. External events always use full refit. `yields: false`: no supporting pane gives way to
 *  make room (a curated page's views stay where the person put them; only the fresh pane folds). `makeRoom`: with no
 *  room for the fresh pane, other panes fold first (`createJali({ noRoom: "show" })`); the fresh pane folds only when
 *  none of them can make room. */
interface FitPolicy {
  mode?: "full" | "fold";
  fresh?: string;
  keep?: readonly string[];
  yields?: boolean | undefined;
  makeRoom?: boolean | undefined;
}

/** The shortest prefix of the folds that fits, without tucks (one replay, carried forward fold by fold). */
function unfoldPrefix(layout: Layout, current: string[], ctx: LayoutContext): string[] {
  const probe = { ...layout, overlay: { ...overlayOf(layout), tucks: [] } };
  let r = run(probe, ctx.fit);
  for (let k = 0; k < current.length; k++) {
    if (!misfit(r.full.root, ctx.fit, ctx.paneCap)) return current.slice(0, k);
    r = extend(r, current[k]!, true);
  }
  return current;
}
/**
 * Where fitting starts: the recorded folds that took effect, or (`unfold`) the shortest prefix of them that fits, as
 * a replay to fold on from. Without tucks that is one replay, stopped at the first prefix that fits. A tuck's home
 * depends on every fold, so with tucks the prefix is found without them and replayed again.
 */
function startFrom(layout: Layout, ctx: LayoutContext, unfold: boolean): Run {
  const o = overlayOf(layout);
  if (o.tucks.length) {
    const replayed = replay(layout, o.folds, ctx.fit).applied;
    return run(layout, ctx.fit, unfold ? unfoldPrefix(layout, replayed, ctx) : replayed);
  }
  let r = run(layout, ctx.fit);
  for (const id of o.folds) {
    // A stale record leaves the replay as it was, so checking again changes nothing.
    if (unfold && !misfit(r.full.root, ctx.fit, ctx.paneCap)) break;
    r = extend(r, id, true);
  }
  return { ...r, folds: [...r.full.applied] };
}

/** How far the projection overflows the room, in px along both axes. */
const overflow = (root: Projected, fit: LayoutContext["fit"]) =>
  Math.max(0, root.bounds.width - fit.width) + Math.max(0, root.bounds.height - fit.height);

/** One pass of folding: what it folds for, and the replay it has reached. */
interface Folding {
  view: ViewState;
  ctx: LayoutContext;
  policy: FitPolicy;
  keep: ReadonlySet<string>;
  current: Run;
  /** `start` is kept for a second pass; every later replay is this pass's own, so it folds on in place. */
  owned: boolean;
}

/** The next fold, and why: a pane that gives way (`yielded`), or the fresh pane itself (`fresh`). */
type Fold = { id: string; yielded?: true; fresh?: true };

/** Fold on from `start` until the layout fits. Returns the replay of the folds it settles on. */
function foldUntilFit(
  view: ViewState,
  start: Run,
  ctx: LayoutContext,
  policy: FitPolicy,
  yields = policy.yields ?? true,
): Run {
  const f: Folding = {
    view,
    ctx,
    policy,
    keep: new Set(policy.keep ?? []),
    current: start,
    owned: false,
  };
  let yielded = false,
    freshFolded = false;
  for (let fold = nextFold(f, yields); fold; fold = nextFold(f, yields)) {
    f.current = extend(f.current, fold.id, f.owned);
    f.owned = true;
    yielded ||= !!fold.yielded;
    freshFolded ||= !!fold.fresh;
  }
  // Panes that gave way for nothing (the fresh pane folded anyway) stay where they were.
  if (yielded && freshFoldedAnyway(f, freshFolded))
    return foldUntilFit(view, start, ctx, policy, false);
  return f.current;
}

/** The fresh pane folded after all: making room, as the fold chosen; else, among the folds it settled on. */
const freshFoldedAnyway = ({ policy, current }: Folding, freshFolded: boolean) =>
  policy.makeRoom ? freshFolded : !!policy.fresh && current.folds.includes(policy.fresh);

/** What folds next while the layout doesn't fit; nothing once it fits, or nothing is left to fold. */
function nextFold(f: Folding, yields: boolean): Fold | undefined {
  const { fit, paneCap } = f.ctx;
  const { root } = f.current.full;
  if (!misfit(root, fit, paneCap)) return undefined;
  const displayed = slots(root);
  if (displayed.length < 2) return undefined;
  const fresh = freshSlot(f.policy, displayed);
  const small = tooSmall(root, fit);
  const given = small && yields ? givesWay(f, displayed, fresh) : undefined;
  if (given) return { id: given, yielded: true };
  const choice = chosen(f, displayed, fresh, small);
  if (!choice) return undefined;
  return choice === fresh ? { id: choice.id, fresh: true } : { id: choice.id };
}

/** Over the cap alone, prefer the oldest eligible pane. No room: the fresh pane becomes a tab of its source. Else
 *  chooseFold's choice. */
function chosen(
  f: Folding,
  displayed: Projected[],
  fresh: Projected | undefined,
  small: boolean,
): Projected | undefined {
  const { root, order } = f.current.full;
  return (small ? fresh : (oldest(f, displayed) ?? fresh)) ?? chooseFold(root, f.view, order);
}

/** The fresh pane's slot. Making room, a pane that gives way may fold into it: then the group is its slot. */
function freshSlot(policy: FitPolicy, displayed: Projected[]): Projected | undefined {
  if (!policy.fresh) return undefined;
  return displayed.find((s) =>
    policy.makeRoom
      ? allPanes(s).some((p) => p.id === policy.fresh)
      : s.pane && s.id === policy.fresh,
  );
}

/** No room: a pane that gives way, so long as its fold makes room. */
function givesWay(f: Folding, displayed: Projected[], fresh: Projected | undefined) {
  const now = overflow(f.current.full.root, f.ctx.fit);
  return (
    supportingGives(f, displayed, now) ??
    (fresh && f.policy.makeRoom ? leastUsedGives(f, now) : undefined)
  );
}

/** How far folding `id` leaves the projection overflowing. */
const overflowAfter = (f: Folding, id: string) =>
  overflow(extend(f.current, id).full.root, f.ctx.fit);

/** A supporting pane of a designed arrangement gives way, but only one whose fold makes room: the one that makes the
 *  most, else the latest. */
function supportingGives(f: Folding, displayed: Projected[], now: number): string | undefined {
  const { order } = f.current.full;
  const supporting = (s: Projected) =>
    allPanes(s).every((p) => p.pane!.priority === "supporting") &&
    !f.keep.has(s.id) &&
    !allPanes(s).some((p) => p.id === f.view.focused);
  return displayed
    .filter(supporting)
    .map((s) => ({ s, after: overflowAfter(f, s.id) }))
    .filter((c) => c.after < now - 1e-7)
    .sort((a, b) => a.after - b.after || (order.get(b.s.id) ?? 0) - (order.get(a.s.id) ?? 0))[0]?.s
    .id;
}

/** Room for an opened pane: the panes in least use fold first (chooseFold's order), never the opened pane, its source
 *  or a primary pane, and only a fold that makes room. */
function leastUsedGives(f: Folding, now: number): string | undefined {
  const { root, order } = f.current.full;
  return rankFolds(root, f.view, order).find(
    (s) =>
      !allPanes(s).some((p) => f.keep.has(p.id) || p.pane!.priority === "primary") &&
      overflowAfter(f, s.id) < now - 1e-7,
  )?.id;
}

/** The oldest pane that may fold: not kept, focused, kept beside its source or primary. */
function oldest(f: Folding, displayed: Projected[]): Projected | undefined {
  const { root, order } = f.current.full;
  const ages = new Map(
    allPanes(root).map((p) => [p.id, p.pane!.born ?? order.get(p.id) ?? Infinity]),
  );
  const eligible = (s: Projected) =>
    s.pane &&
    !f.keep.has(s.id) &&
    s.id !== f.view.focused &&
    !s.pane.kept &&
    s.pane.priority !== "primary";
  return displayed.filter(eligible).sort((a, b) => ages.get(a.id)! - ages.get(b.id)!)[0];
}

/** `root`: the fitted projection (its groups' shown tabs are chosen on it). */
function shownTabs(
  layout: Layout,
  view: ViewState,
  root: Projected,
  newlyFolded: boolean,
): Record<string, string> {
  const present = new Set(allPanes(root).map((p) => p.id));
  // Retain choices while both panes exist, including while their group is absorbed or unfolded.
  const shown = Object.fromEntries(
    Object.entries(layout.overlay?.shown ?? {}).filter(
      ([home, pane]) => present.has(home) && present.has(pane),
    ),
  );
  if (newlyFolded && view.focused) {
    const group = autos(root).find((g) => contains(g, view.focused));
    if (group) {
      choose(group, shown);
      if (
        !contains(
          group.children.find((c) => c.id === group.active)!,
          view.focused,
        )
      )
        shown[group.home!] = view.focused;
    }
  }
  return shown;
}

const plainFitCache = new WeakMap<
  Layout["root"],
  {
    gap: number;
    kinds: LayoutContext["fit"]["kinds"];
    width: number;
    height: number;
    count: number;
  }
>();

export function fitLayout(
  layout: Layout,
  view: ViewState,
  ctx: LayoutContext,
  policy: FitPolicy = {},
): Layout {
  ctx = checkContext(ctx);
  const o = overlayOf(layout);
  const plain =
    o.folds.length === 0 &&
    o.tucks.length === 0 &&
    !o.hidden?.length &&
    Object.keys(o.shown).length === 0 &&
    !policy.fresh &&
    !policy.makeRoom;
  if (plain) {
    const cached = plainFitCache.get(layout.root);
    if (
      cached &&
      cached.gap === ctx.fit.gap &&
      cached.kinds === ctx.fit.kinds &&
      cached.width <= ctx.fit.width + 1e-7 &&
      cached.height <= ctx.fit.height + 1e-7 &&
      cached.count <= ctx.paneCap
    )
      return layout;
  }
  const start = startFrom(layout, ctx, policy.mode !== "fold");
  if (plain) {
    const root = start.full.root;
    plainFitCache.set(layout.root, {
      gap: ctx.fit.gap,
      kinds: ctx.fit.kinds,
      width: root.bounds.width,
      height: root.bounds.height,
      count: slots(root).length,
    });
  }
  const prefix = start.folds.length;
  const fitted = foldUntilFit(view, start, ctx, policy);
  const folds = fitted.folds;
  const shown = shownTabs(layout, view, fitted.full.root, folds.length > prefix);
  const sameFolds = folds.length === o.folds.length && folds.every((id, i) => id === o.folds[i]);
  const sameShown =
    Object.keys(shown).length === Object.keys(o.shown).length &&
    Object.entries(shown).every(([k, v]) => o.shown[k] === v);
  return sameFolds && sameShown ? layout : withOverlay(layout, { ...o, folds, shown });
}

/** Only external events (resize, cap change, URL arrival) call this public full refit. */
export function refit(layout: Layout, view: ViewState, ctx: LayoutContext): Layout {
  return fitLayout(layout, view, ctx);
}
