/**
 * A change landing in the proposal: a view op's view and patch, or a layout op's layout, once the host and the person
 * agree to what it removes (state/commit/guard.ts), with what goes with the panes it changed (undo, pane records, the
 * work discarded) and what is said of it.
 */
import type { Layout, NodeId, PaneNode, UndoEntry, ViewState } from "../../layout/types";
import { linkUsage, MAX_LINK_TEXT, pastLimits } from "../../layout/codec/limits";
import type { PaneKinds } from "../../kinds/registry";
import { own } from "../../own";
import { say } from "../messages";
import { closedPanes, pruneUndo } from "../undo";
import { discardedReports, prunedReports } from "../reports";
import { ownedPaneState, ownedSelection } from "../pane-state";
import type { UiState } from "../types";
import {
  DONE,
  refused,
  type Change,
  type Geometry,
  type HistoryMode,
  type LinkState,
  type Op,
  type Toast,
} from "./outcome";
import { POLICY, STABLE, geometryOf } from "./policy";
import { askHost, unsavedWork } from "./guard";
import { paneDiff } from "../pane-diff";
import { fx, ok, set, snap, type ApplyIO, type Making, type Res, type Run } from "./proposal";

/**
 * A change whose address no instance would reopen (layout/codec/limits.ts): more nodes or levels than a link holds,
 * more panes opened on a curated page than its link opens, or, where the instance writes an address, more text than a
 * reader reads. Measured on the whole state the change proposes. What was already past a limit may stay or shrink.
 */
function pastLinks(io: ApplyIO, from: LinkState, to: LinkState): boolean {
  if (pastLimits(linkUsage(from.layout, !!from.page), linkUsage(to.layout, !!to.page))) return true;
  if (!io.linkText) return false;
  const text = io.linkText(to);
  return text > MAX_LINK_TEXT && text > io.linkText(from);
}

/**
 * Per-pane records for the panes that can still use them. A pane's own state stays while a pane with its id shows
 * its object, in the layout or as a closed pane an undo could bring back; a pane that now shows another object
 * starts afresh. A list's selection stays with the list it was made in. `prior`: the state before this change.
 */
function prunePanes(
  s: UiState,
  layout: Layout,
  undo: UndoEntry[],
  kinds: PaneKinds,
  prior: UiState,
  dockPanes: readonly PaneNode[] = [],
): Partial<UiState> {
  // What panes reported goes with the pane, and what described its object goes when it shows another
  // (state/reports.ts); the maps made from the reports follow them (state/invariants.ts).
  const d = paneDiff(s.layout, layout);
  const keptAfter = dockPanes.length
    ? new Map([...d.after, ...dockPanes.map((p) => [p.id, p] as const)])
    : d.after;
  const paneReports = prunedReports(s.paneReports, keptAfter, d.replaced);
  // A pane's own state stays while a pane with its id shows its object, here or in the undo stack; a list's selection
  // stays with the list it was made in (state/pane-state.ts).
  const owned = ownedPaneState(s, kinds, layout, [...closedPanes(undo), ...dockPanes]);
  const selected = ownedSelection(prior, s.selection, kinds, layout);
  return {
    ...(owned.paneState !== s.paneState || owned.paneStateHeld !== s.paneStateHeld ? owned : {}),
    ...(selected.selection !== s.selection || selected.selectionOf !== s.selectionOf
      ? selected
      : {}),
    ...(paneReports !== s.paneReports ? { paneReports } : {}),
  };
}

const sameView = (a: ViewState, b: ViewState) =>
  a.focused === b.focused && a.zoomed === b.zoomed && a.peek === b.peek;

const writeUrl = (c: Run, mode: HistoryMode) => mode !== "none" && fx(c, () => c.io.url(mode));

/** Said once the change commits: its announcement and its toast, when there are. */
function tell(c: Run, msg: string | undefined, toast: Toast | undefined): void {
  if (msg) fx(c, () => c.io.announce(msg));
  if (toast) fx(c, () => c.io.toast(toast));
}

/** The change `o` proposes from `s`. */
function making(s: UiState, o: Change): Making {
  const next = { layout: o.layout ?? s.layout, view: o.view ?? s.view };
  const has = <K extends keyof UiState>(k: K) => !!o.patch && k in o.patch;
  return {
    o,
    s,
    p: POLICY[o.op],
    next,
    proposed: {
      layout: next.layout,
      view: next.view,
      page: has("page") ? (o.patch!.page ?? null) : s.page,
      presetId: has("presetId") ? o.patch!.presetId : s.presetId,
    },
  };
}

/** A change: a view op's, or a layout op's, which asks first what it must. */
export function change(c: Run, o: Change): Res {
  const m = making(c.p.state, o);
  const res = m.p.writes === "view" ? viewChange(c, m) : layoutChange(c, m);
  if (res) return res;
  const { focusDom, defer } = o;
  if (focusDom) fx(c, () => c.io.focus(focusDom));
  if (defer) fx(c, () => c.io.defer?.(defer));
  return ok(o.result === undefined ? DONE : { ok: true, pane: o.result });
}

/** A selection the patch brings, kept only for the panes that can use it (state/pane-state.ts). */
function ownedOf(c: Run, s: UiState, patch: Partial<UiState> | undefined): Partial<UiState> {
  const selection = patch?.selection;
  return selection && selection !== s.selection
    ? ownedSelection(s, selection, snap(c).env.kinds, s.layout)
    : {};
}

/** A view op: its view and patch, and the URL write that always follows it. */
function viewChange(c: Run, { o, s, p, next, proposed }: Making): Res | undefined {
  const history = o.history ?? p.history;
  // A view the address holds (zoom, scroll) is part of the link too: one past what a reader reads isn't made.
  if (next.view !== s.view && history !== "none" && pastLinks(c.io, s, proposed))
    return ok(refused("blocked"));
  if (next.view !== s.view || o.patch)
    set(c, { view: next.view, ...o.patch, ...ownedOf(c, s, o.patch) });
  writeUrl(c, history);
  tell(c, o.msg, o.toast);
  return undefined;
}

/** What of a layout change is new. `discarding`: panes whose unsaved work the person agreed to discard. */
interface Changed {
  layoutChanged: boolean;
  viewChanged: boolean;
  discarding: NodeId[];
}

/** A layout op: the layout and view together, once the host and the person agree to what it removes. */
function layoutChange(c: Run, m: Making): Res | undefined {
  const { s, next } = m;
  const layoutChanged = next.layout !== s.layout,
    viewChanged = !sameView(next.view, s.view);
  if ((layoutChanged || viewChanged) && pastLinks(c.io, s, m.proposed))
    return ok(refused("blocked"));
  // Unsaved work is never lost without asking. A following detail keeps its object instead (it moves on its own
  // while the person browses the list: a question each time would be worse).
  // The host is asked first (beforeClose); its yes still meets Jali's own question about unsaved work.
  const asked = askHost(c, m);
  if (asked) return asked;
  const discarding = unsavedWork(c, m, layoutChanged);
  if (!Array.isArray(discarding)) return discarding;
  const d: Changed = { layoutChanged, viewChanged, discarding };
  if (changes(m, d)) commit(c, m, d);
  writeUrl(c, historyOf(m, d));
  return undefined;
}

/** Whether a layout op has anything to commit. */
const changes = ({ o }: Making, d: Changed) =>
  d.layoutChanged || d.viewChanged || !!o.patch || !!o.undo;

/** The history a layout op writes: its op's for a layout change, a replace for a view one. */
const historyOf = ({ o, p }: Making, d: Changed): HistoryMode =>
  o.history ?? (d.layoutChanged ? p.history : d.viewChanged ? "replace" : "none");

/** Write a layout op's change into the proposal, with what it discards and what it says. */
function commit(c: Run, m: Making, d: Changed): void {
  const { o, s, p, next } = m;
  // Whatever the op, panes move when a maximised one is restored.
  const restored = s.view.zoomed && !next.view.zoomed;
  const geometry = d.layoutChanged && (o.geometry ?? (restored ? "reshape" : p.geometry));
  const check = measuredBefore(c, m, geometry);
  // A reshape is counted, so the instance can let panes slide to their new place.
  const motion = geometry === "reshape" ? { reshapes: s.reshapes + 1 } : {};
  set(c, landing(c, m, d, motion));
  if (d.layoutChanged) fx(c, () => c.io.committed?.(o.op, c.action));
  if (check) measured(c, o.op, check);
  tell(c, announced(m, d), d.layoutChanged ? o.toast : undefined);
}

/** What a layout op says: its message, when the layout changed, or the focus for an op that says so. */
const announced = ({ o, p }: Making, d: Changed) =>
  p.announceWhen === "always" || d.layoutChanged || (p.announceWhen === "change" && d.viewChanged)
    ? o.msg
    : undefined;

/** A focus or swap op's geometry is measured: what it shows can change rects. Only then is the model built for it. While
 *  one pane stays maximised its slot is the whole room, whichever pane has it: nothing to measure. */
const measuredBefore = (c: Run, { s }: Making, geometry: Geometry | false) =>
  !s.view.zoomed && (geometry === "focus" || geometry === "swap") && geometryOf(snap(c).m);

/** The state a layout op commits: its layout, view and patch, and what goes with the panes it changed. */
function landing(
  c: Run,
  { o, s, next }: Making,
  d: Changed,
  motion: Partial<UiState>,
): Partial<UiState> {
  const undoStack = pruneUndo(o.undo ?? s.undoStack, next.layout, snap(c).env.kinds);
  const kept = discard(c, s, d.discarding);
  // A pane's state goes with the last way back to it: the layout changing, or an undo entry dropped.
  const pruned =
    d.layoutChanged || undoStack !== s.undoStack
      ? prunePanes(
          { ...s, ...kept, ...o.patch },
          next.layout,
          undoStack,
          snap(c).env.kinds,
          s,
          snap(c).env.docks?.panes(),
        )
      : {};
  return {
    layout: next.layout,
    view: d.layoutChanged || d.viewChanged ? next.view : s.view,
    ...kept,
    ...o.patch,
    ...motion,
    ...pruned,
    undoStack,
  };
}

/** The work the person discarded goes in this commit, never before it: an answer that changes nothing keeps it. */
function discard(c: Run, s: UiState, discarding: NodeId[]): Partial<UiState> {
  if (!discarding.length) return {};
  const text = say(snap(c)).discarded(discarding.length);
  fx(c, () => c.io.announce(text));
  // Saved under the pane's id, a draft would come back with a reload or Back.
  const drafts = discarding.flatMap((pane) => {
    const of = own(s.paneStateOf, pane);
    return of === undefined ? [] : [{ pane, of }];
  });
  if (drafts.length) fx(c, () => c.io.discarded?.(drafts));
  return {
    paneReports: discardedReports(s.paneReports, discarding),
    // A draft kept in the pane's own state is discarded too: an undo must not bring it back.
    paneState: Object.fromEntries(
      Object.entries(s.paneState).filter(([id]) => !discarding.includes(id)),
    ),
  };
}

/** A focus or swap op's rects, measured after it against `before`. */
function measured(c: Run, op: Op, before: string): void {
  const after = geometryOf(snap(c).m);
  if (after === before) return;
  // Rects moved: they slide there, as for a reshape. For an op that never moves anything, it's a bug.
  set(c, { reshapes: c.p.state.reshapes + 1 });
  if (STABLE.has(op)) fx(c, () => c.io.unstable?.(op, before, after));
}
