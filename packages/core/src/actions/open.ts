import * as core from "../layout/engine";
import { treeSide } from "../layout/geometry/direction";
import type {
  Edge,
  Layout,
  NodeId,
  ObjectRef,
  OpenResult,
  PaneNode,
  ViewState,
} from "../layout/types";
import type { PageOpening } from "../page/definition";
import type { PaneKinds } from "../kinds/registry";
import { refuse, type Change, type Outcome, type Snapshot } from "../state/commit/outcome";
import type { Model } from "../state/model";
import { say } from "../state/messages";
import { follow, followLater, followerOnScreen, sameRef, setKept } from "./follow";
import { own } from "../own";
import { allows } from "./allow";
import { layoutNeeded, uses, type Step } from "./step";
import { peekSheet } from "./peek-sheet";
import { policyOf } from "./layout-policy";

/** What a new split or a stack's "+" shows until the person chooses an object: the instance's launcher. */
const launcherOf = (x: Snapshot): ObjectRef | undefined =>
  x.env.launcher ? { kind: x.env.launcher, params: {} } : undefined;
const RECENT_MAX = 8;
const unzoomed = core.tree.unzoom;

/** Recent with `refs` added, newest first, without repeats or kinds that are not recordable. */
export function withRecent(kinds: PaneKinds, recent: ObjectRef[], refs: ObjectRef[]): ObjectRef[] {
  let out = recent;
  for (const ref of refs)
    if (kinds.isRecordable(ref)) out = [ref, ...out.filter((r) => !kinds.sameRecent(r, ref))];
  return out.slice(0, RECENT_MAX);
}

/** The pane already showing `ref`, other than `except`. Scratch kinds (no identity) never count. */
export function openPaneFor(m: Model, ref: ObjectRef, except?: NodeId): PaneNode | undefined {
  if (m.env.kinds.identityOf(ref) === undefined) return undefined;
  return m.panes.find((p) => p.id !== except && m.env.kinds.sameObject(p.ref, ref));
}

/**
 * Pane `id` already shows what was asked for: it is brought forward (`reveal`) in `layout` and given `view` (by
 * default focused, nothing maximised), and `msg` says it was open already.
 */
export function showExisting(
  x: Snapshot,
  id: NodeId,
  msg: string,
  view: ViewState = core.focus(unzoomed(x.s.view), id, x.ctx),
  layout: Layout = x.s.layout,
): Change {
  return { op: "focusExisting", layout: core.reveal(layout, id, x.ctx), view, msg, result: id };
}

/** The pane of `source`'s chain of links that shows `ref`'s object: `source`, a pane up its chain, or one it opened. */
function chainPaneFor({ m }: Snapshot, source: NodeId, ref: ObjectRef): NodeId | undefined {
  const { kinds } = m.env;
  if (kinds.identityOf(ref) === undefined) return undefined;
  const shows = (id: NodeId | undefined) => {
    const p = m.pane(id);
    return !!p && kinds.sameObject(p.ref, ref);
  };
  const seen = new Set<NodeId>();
  for (let up: NodeId | undefined = source; up && !seen.has(up); up = m.pane(up)?.linkedTo) {
    if (shows(up)) return up;
    seen.add(up);
  }
  return m.panes.find((p) => p.linkedTo === source && shows(p.id))?.id;
}

/** Where `openBeside` puts the new pane. */
export interface OpenBesideOptions {
  /** The side of the source the new pane opens on, as on screen: "right" is the right in either reading direction.
   *  Default: after the source in reading order (the right, or the left right to left). */
  edge?: Edge;
  /** What happens with no room for it, for this link: the instance's `noRoom` otherwise (default `"show"`). */
  noRoom?: NoRoom;
  /** `false`: focus stays where it is, for code that opens a link for another pane than the person's; that pane is
   *  never folded to make room. Default: focus goes to the source. A pane that opens in front of its source is focused
   *  when focus was in the source, and on a phone always. */
  focus?: false;
}

// A JavaScript caller may pass true. Only explicit false changes the default behaviour.
type CheckedOptions = Omit<OpenBesideOptions, "focus"> & { focus?: boolean };

/**
 * What a link opened beside its source does when there is no room for it (`createJali({ noRoom })`).
 *  - `"show"` (default): it shows. The panes in least use fold to make room; where even it and its source can't fit
 *    side by side, it is the front tab of its source, focused, and the source is a tab away. On a phone, it is the
 *    pane shown. A link that shows a pane already open brings that pane to the front.
 *  - `"fold"`: it folds into a tab behind its source at once, and the person stays where they were: on the source,
 *    and on a phone in the source's pane.
 * A curated page always shows it, as the front tab of its source when there is no room.
 */
export type NoRoom = "show" | "fold";

/**
 * Focus stays in the source, unless the new pane goes in front of it for want of room or a phone shows it (`NoRoom`).
 * Opening the source's selected item (a list's row) links the new pane
 * to the selection: it follows it, or, when the list already has a following detail, it opens kept beside it for
 * comparison (layout/ops/follow.ts). The selected item is the selected object itself or, for another kind, what that
 * kind's `follow` shows for it (a chart for a watchlist's selected quote). Any other link opens a plain linked pane.
 * `edge` only says where a new pane goes: a link that replaces the source's earlier one, or shows a pane already open,
 * leaves that pane where it is. Where `allow` turns `open` off for the source, the link opens in the peek sheet instead,
 * in the free layout and on a curated page alike.
 */
export function openBeside(
  x: Snapshot,
  source: NodeId,
  ref: ObjectRef,
  opts: CheckedOptions = {},
): Outcome {
  const { s, ctx } = x;
  const anchor = x.env.docks?.anchor(x, source) ?? source;
  if (!allows(x, anchor, "open")) return peekSheet(x, ref, anchor);
  // `edge` is a screen side, as for move and split; the tree's own sides swap right to left. Default: after the source.
  const edge = opts.edge ? treeSide(opts.edge, ctx.dir) : "right";
  // A curated page decides how its links open (page/engine.ts `opening`): a peek, the pane already showing the
  // object, or where an opened pane goes and what opening one starts.
  const page = policyOf(x).opening?.(x, anchor, ref, opts.edge && edge);
  if (page && "instead" in page) return page.instead;
  const selected = own(s.selection, anchor)?.ref;
  const o: Opening = {
    x,
    source: anchor,
    ref,
    opts,
    edge,
    show: !!page || (opts.noRoom ?? x.env.noRoom) !== "fold",
    page,
    selected,
    fromSelection: !!selected && sameRef(x.env.kinds.follow(ref.kind, selected), ref),
  };
  return shownAlready(o) ?? openNew(o);
}

/** A link being opened beside its source, on a curated page (`page`) or in the free layout. */
interface Opening {
  x: Snapshot;
  source: NodeId;
  ref: ObjectRef;
  opts: CheckedOptions;
  edge: Edge;
  /** No room: it shows (`NoRoom`), as it always does on a curated page. */
  show: boolean;
  page: Exclude<PageOpening, { instead: Outcome }> | undefined;
  /** The source's selected item, and whether the link opens it. */
  selected: ObjectRef | undefined;
  fromSelection: boolean;
}

/** A phone shows one pane at a time (two stacked, at most): an opened pane is on screen only once it is focused. */
const front = ({ x: { s, m, ctx }, opts }: Opening, id: NodeId) => {
  if (m.onePane) return core.focus(s.view, id, ctx);
  if (opts.focus === false || !s.view.focused) return s.view;
  // Shown in front of the focused pane (short of room, the two share one place): focus goes with it, as it does to a
  // new pane that opens as the front tab of its source, instead of staying on a pane now behind a tab.
  const behind = core.boxFor(
    core.resolve(core.reveal(s.layout, id, ctx), unzoomed(s.view), ctx),
    s.view.focused,
  )?.hidden;
  return behind ? core.focus(s.view, id, ctx) : s.view;
};

/** What a link does with a pane that shows its object already, instead of a copy; nothing when there is none. */
const shownAlready = (o: Opening): Outcome | undefined =>
  (o.fromSelection ? (followerShows(o) ?? detailShows(o)) : undefined) ?? chainShows(o);

/**
 * The list already has a following detail. Opening its row shows the row there now, never a second copy. One on screen
 * that shows the row already is kept on it (keep it, browse on: the next open makes a new follower). One off screen (on
 * a phone, or behind a tab) comes to the front, still following: opening asked to see it, not to keep it.
 */
function followerShows(o: Opening): Outcome | undefined {
  const { x, source, ref, selected } = o;
  const showing = core.follower(x.s.layout, source, ref.kind);
  if (!showing) return undefined;
  const { id } = showing;
  const seen = followerOnScreen(x, source, ref.kind);
  // Off screen, on the row already: `detailShows` brings it to the front.
  if (sameRef(showing.ref, ref)) return seen ? setKept(x, id, true) : undefined;
  return [
    { op: "select", defer: followLater(source, null) },
    (y) => follow(y, source, selected!),
    seen ? null : (y) => showInstead({ ...o, x: y }, id, ""),
  ];
}

/** A detail of this list already shows the row (one kept earlier, or its follower, off screen): show that one. */
function detailShows(o: Opening): Outcome | undefined {
  const { m } = o.x;
  const detail = m.panes.find((p) => p.linkedTo === o.source && sameRef(p.ref, o.ref));
  return detail && showInstead(o, detail.id);
}

/** Pane `id` instead of a copy: brought to the front, or, where links fold, left where it is. */
const showInstead = (
  o: Opening,
  id: NodeId,
  msg = say(o.x).alreadyOpenBeside(o.x.m.title(id)),
): Change => (o.show ? showExisting(o.x, id, msg, front(o, id)) : { op: "focus", msg, result: id });

/**
 * A link never copies a pane of its own chain: the source itself, a pane it came from (up the chain), or a pane it
 * opened. That pane is shown instead and focus stays. Another chain may show the same object: the person may want
 * two customers' orders side by side.
 */
function chainShows(o: Opening): Outcome | undefined {
  const { s } = o.x;
  const inChain = !o.page ? chainPaneFor(o.x, o.source, o.ref) : undefined;
  if (!inChain) return undefined;
  const shown = showInstead(o, inChain);
  // Already on screen, nothing changes but what is said.
  const same = shown.layout === s.layout && shown.view === s.view;
  return same ? { ...shown, op: "focus" } : shown;
}

/** A new pane for the link. In a curated page nothing the person placed gives way for an opened pane: short of room,
 *  it opens as a tab. */
function openNew(o: Opening): Outcome {
  const { x, source, ref, page, fromSelection } = o;
  const { s, m, ctx } = x;
  const r = core.open(
    s.layout,
    unzoomed(s.view),
    source,
    o.edge,
    ref,
    ctx,
    true,
    page?.place,
    openOptions(o),
  );
  let layout = r.layout,
    opened = r.opened,
    sent: NodeId[] = [],
    view = openedView(o, r);
  if (page && r.mode === "tab") ({ layout, view, opened, sent } = page.asTab(fromSelection));
  const said = openedSaid(o, r.mode, layout, opened);
  return {
    op: "open",
    layout,
    view,
    msg: sent.length ? say(x).both(said, say(x).sentToTabs(sent.map((id) => m.title(id)))) : said,
    patch: { recent: withRecent(x.env.kinds, s.recent, [ref]), ...page?.patch },
    result: opened,
  };
}

const openOptions = ({ x, opts, page, fromSelection, show }: Opening): core.OpenOptions => {
  // Focus that stays where it is (`focus: false`) stays on a pane on screen: the fit keeps it.
  const stays = opts.focus === false ? x.s.view.focused : undefined;
  return {
    ...(page ? { yields: false } : {}),
    ...(fromSelection ? { fromSelection } : {}),
    ...(show && !page ? { show } : {}),
    ...(stays ? { keep: stays } : {}),
  };
};

/** What is said of the opened pane: kept beside a following detail, or opened. */
function openedSaid(o: Opening, mode: OpenResult["mode"], layout: Layout, opened: NodeId): string {
  const { x, ref, source } = o;
  const openedKept =
    !!core.tree.panes(layout.root).find((p) => p.id === opened)?.kept && o.fromSelection;
  return openedKept && mode === "beside"
    ? say(x).openedKept(x.env.kinds.title(ref), x.m.title(source))
    : say(x).openedBeside(mode, x.env.kinds.title(ref), x.m.title(source));
}

/** Whether focus goes to the opened pane: it covers the pane focus was in (not one `focus: false` keeps), or a phone. */
function goesForward({ x: { s, m }, opts, source, show, page }: Opening, r: OpenResult) {
  const elsewhere = opts.focus === false && !!s.view.focused && s.view.focused !== source;
  const covered = r.view.focused === r.opened && !elsewhere;
  return show && !page && (covered || m.onePane);
}

/**
 * Focus stays in the source, so the person can open the next link from it, unless the opened pane is in front of
 * the source (no room beside it) or a phone shows one pane at a time. With `focus: false` it stays where it was
 * (the fit keeps that pane on screen: openOptions), for code opening a link for a pane the person isn't in; only
 * when that was the source, now covered, does it go to the opened pane.
 */
function openedView(o: Opening, r: OpenResult): ViewState {
  const { s, ctx } = o.x;
  const still = o.opts.focus === false;
  const stay = still ? (s.view.focused ?? o.source) : o.source;
  const covered = () => core.boxFor(core.resolve(r.layout, r.view, ctx), stay)?.hidden;
  if (goesForward(o, r) || (still && !o.page && covered()))
    return core.focus(r.view, r.opened, ctx);
  return {
    ...r.view,
    focused: stay,
    focusHistory: r.view.focusHistory.length ? r.view.focusHistory : [stay],
  };
}

/** What Split needs of pane `id` (default: the focused one): a launcher to put beside it, and the free layout (a
 *  curated page's layout is its design, and links open panes there). The pane must allow `open`. */
const splitCheck = ({ s, m, env }: Snapshot, id = s.view.focused) =>
  !env.launcher || s.page
    ? refuse("unavailable")
    : !id || !m.pane(id)
      ? refuse("not-found")
      : undefined;

/** Split opens a launcher beside the pane, not a copy of it; focus moves in, because the person is about to choose.
 *  Without a direction: right for a wide pane, down for a tall one. */
export const split: Step<[NodeId?, ("right" | "bottom")?]> = {
  check: splitCheck,
  control: uses("open"),
  run(x, target = x.s.view.focused!, direction) {
    const { s, m, ctx } = x;
    const box = core.boxFor(m.resolved, target);
    const dir = direction ?? (box && box.rect.height > box.rect.width ? "bottom" : "right");
    // `dir` is the screen's: "Split right" opens on the right in either reading direction.
    const r = core.split(
      s.layout,
      unzoomed(s.view),
      target,
      treeSide(dir, ctx.dir),
      launcherOf(x)!,
      ctx,
    );
    return {
      op: "split",
      layout: r.layout,
      view: core.focus(r.view, r.opened, ctx),
      msg: say(x).split(r.mode, dir, m.title(target)),
      result: r.opened,
    };
  },
};

/** "Split auto": the focused pane, right for a wide pane, down for a tall one. */
export const splitAuto: Step<[]> = {
  check: (x) => splitCheck(x),
  control: (x) => uses("open")(x),
  run: (x) => split.run(x),
};

/**
 * Show `ref` in pane `id`, in place (same node, new ref). If the object is already open elsewhere, focus that pane
 * instead and quietly drop a transient pane: one object, one pane.
 */
export function openHere(x: Snapshot, id: NodeId, ref: ObjectRef): Outcome {
  const { s, m, ctx } = x;
  const p = m.pane(id);
  if (!p) return null;
  const patch = { recent: withRecent(x.env.kinds, s.recent, [ref]) };
  const dup = openPaneFor(m, ref, id);
  if (dup) {
    let layout = s.layout,
      view = unzoomed(s.view);
    if (x.env.kinds.isTransient(p.ref) && m.panes.length > 1)
      ({ layout, view } = core.close(layout, view, id, ctx));
    const msg = say(m).alreadyOpen(x.env.kinds.title(dup.ref));
    return { ...showExisting(x, dup.id, msg, core.focus(view, dup.id, ctx), layout), patch };
  }
  // Choosing in a launcher fills a placeholder: the chosen object settles to its own measure (a reshape), not the
  // placeholder's slot. Replacing a real object keeps the slot (a swap).
  // The pane is focused, so it is shown: one behind another tab has its tab chosen, as `focus` does.
  const transient = x.env.kinds.isTransient(p.ref);
  const layout = core.reveal(
    core.setRef(s.layout, s.view, id, ref, ctx, transient ? { hold: false } : undefined),
    id,
    ctx,
  );
  return {
    op: "openHere",
    ...(transient ? { geometry: "reshape" as const } : {}),
    layout,
    view: core.focus(s.view, id, ctx),
    msg: say(m).opened(x.env.kinds.title(ref)),
    patch,
    result: id,
  };
}

/** Esc on an untouched launcher: close it without an undo toast; focus returns to where it came from. */
export function dismiss({ s, m, ctx }: Snapshot, id: NodeId): Outcome {
  if (!m.pane(id)) return null;
  if (m.panes.length <= 1) return refuse("last-pane", say(m).lastPaneStays);
  const r = core.close(s.layout, unzoomed(s.view), id, ctx);
  return {
    op: "dismiss",
    layout: r.layout,
    view: r.view,
    msg: say(m).launcherClosed(m.title(r.view.focused)),
  };
}

/** A new tab of pane `id`: a pane that is there, outside Single view (which has no layout to add a tab to). */
const tabCheck = (x: Snapshot, id: NodeId | undefined) =>
  layoutNeeded(x) ?? (x.m.pane(id) ? undefined : refuse("not-found"));

/** "+" on a tab strip and ⌘K "New tab here": a launcher as a new tab of the pane's stack (or a new stack). */
export const newTab: Step<[NodeId?]> = {
  check: (x, id = x.s.view.focused) =>
    tabCheck(x, id) ?? (x.env.launcher ? undefined : refuse("unavailable")),
  control: uses("open"),
  run(x, id = x.s.view.focused!) {
    const { s, m, ctx } = x;
    const r = core.addTab(s.layout, unzoomed(s.view), id, launcherOf(x)!, ctx);
    return {
      op: "newTab",
      layout: r.layout,
      view: r.view,
      msg: say(x).newTab(m.title(id)),
      result: r.opened,
    };
  },
};

/** `ref` as a new tab of pane `id`'s group (or a new group), shown and focused. Already open: that pane is shown. */
export const addTab: Step<[NodeId, ObjectRef]> = {
  check: (x, id, ref) =>
    tabCheck(x, id) ?? (Object.hasOwn(x.ctx.fit.kinds, ref.kind) ? undefined : refuse("invalid")),
  control: uses("open"),
  run(x, id, ref) {
    const { s, m, ctx } = x;
    const dup = openPaneFor(m, ref);
    if (dup) return showExisting(x, dup.id, say(m).alreadyOpen(m.title(dup.id)));
    const r = core.addTab(s.layout, unzoomed(s.view), id, ref, ctx);
    return {
      op: "newTab",
      layout: r.layout,
      view: r.view,
      msg: say(m).opened(x.env.kinds.title(ref)),
      patch: { recent: withRecent(x.env.kinds, s.recent, [ref]) },
      result: r.opened,
    };
  },
};

/** Seed Recent with what is already on screen (boot, link open), reading order first. */
export const noteOpen = ({ s, env }: Snapshot, refs: ObjectRef[]): Outcome => ({
  op: "patch",
  patch: { recent: withRecent(env.kinds, s.recent, [...refs].reverse()) },
});
