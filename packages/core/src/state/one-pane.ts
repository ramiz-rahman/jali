/**
 * One pane at a time (a phone): the layout is untouched. Widening out restores the arrangement seen just before it
 * began: each stack's active tab and the visible set, provided the layout kept its shape meanwhile. The snapshot and
 * the restore are pure; `createOnePane` settles it as each batch ends.
 */
import * as core from "../layout/engine";
import type { Layout, LayoutContext, LayoutNode, NodeId, ViewState } from "../layout/types";
import type { Outcome, Snapshot } from "./commit/outcome";
import type { Model } from "./model";
import type { Messages } from "./messages";
import type { UiState } from "./types";

export interface WideSnapshot {
  /** Tree shape only (ids, types, order): sizes and active tabs may change without invalidating a restore. */
  shape: string;
  /** Each deliberate stack's active tab. */
  active: Record<NodeId, NodeId>;
  view: ViewState;
}

function snapshotWide(m: Model, view: ViewState): WideSnapshot {
  const active: Record<NodeId, NodeId> = {};
  (function walk(n: LayoutNode) {
    if (n.type === "pane") return;
    if (n.type === "stack") active[n.id] = n.active;
    n.children.forEach((c) => walk(c));
  })(m.layout.root);
  return { shape: core.tree.shape(m.layout.root), active, view };
}

/** `layout` with each deliberate stack showing the tab it showed before, where it still has it. */
function activeAgain(layout: Layout, active: WideSnapshot["active"], ctx: LayoutContext): Layout {
  for (const [stackId, tab] of Object.entries(active)) {
    const st = core.tree.find(layout.root, stackId);
    if (st?.type === "stack" && st.active !== tab && st.children.some((c) => c.id === tab))
      layout = core.setActiveTab(layout, stackId, tab, ctx);
  }
  return layout;
}

/** The view before (its focus, not its zoom; the peek as it is now), when its focus is on screen and the view now's
 *  isn't; else the view now. */
function viewAgain(cur: ViewState, before: ViewState, shown: ReadonlySet<NodeId>): ViewState {
  const earlier: ViewState = { ...before, ...(cur.peek ? { peek: cur.peek } : {}) };
  if (!cur.peek) delete earlier.peek;
  delete earlier.zoomed;
  const keep = !cur.focused || shown.has(cur.focused) || !earlier.focused;
  return keep || !shown.has(earlier.focused!) ? cur : earlier;
}

/**
 * Focus was moved by the switcher meanwhile; the earlier view is used only if it reproduces the earlier visible set
 * (an automatic fold shows its focused tab), otherwise the current view stays. Folds were refitted for the width.
 */
function restoreWide({ s, ctx }: Snapshot, snap: WideSnapshot): Outcome {
  if (snap.shape !== core.tree.shape(s.layout.root)) return null;
  const layout = activeAgain(s.layout, snap.active, ctx);
  const shown = new Set(
    core
      .resolve(layout, s.view, ctx)
      .panes.filter((b) => !b.hidden)
      .map((b) => b.id),
  );
  const view = viewAgain(s.view, snap.view, shown);
  if (layout === s.layout && view === s.view) return null;
  return { op: "wide", layout, view };
}

/** What settling one pane at a time reads and writes of the store. */
interface OnePaneIO {
  get(): UiState;
  model(s: UiState): Model;
  /** The state the batch running started from. */
  batchStart(): UiState | undefined;
  write(patch: Partial<UiState>): void;
  commit(o: Outcome): void;
  announce(text: string): void;
  messages: Messages;
}

/** One pane at a time, settled as each batch ends: it freezes the arrangement the batch started from, or puts the
 *  frozen one back, and says so, in the same batch. */
export function createOnePane(io: OnePaneIO) {
  /** As last settled; undefined until the adapter measures after a start, so an instance with no element, or one only
   *  just mounted, says nothing about it. */
  let onePane: boolean | undefined;
  return {
    /** The adapter measured: the first measure since a start is where it starts. */
    measured() {
      onePane ??= io.model(io.get()).onePane;
    },
    /** A stop: the next start measures afresh. */
    reset() {
      onePane = undefined;
    },
    settle() {
      const state = io.get();
      // A hidden element (no width) says nothing about room: one pane at a time stays as it was.
      if (onePane === undefined || !state.area.width) return;
      const now = io.model(state).onePane;
      if (now === onePane) return;
      onePane = now;
      const from = io.batchStart()!;
      if (now) io.write({ wide: snapshotWide(io.model(from), from.view) });
      else {
        const wide = state.wide;
        if (wide) {
          io.commit((x) => restoreWide(x, wide));
          io.write({ wide: null });
        }
      }
      const said = io.messages.announcements;
      io.announce(now ? said.onePaneOn : said.onePaneOff);
    },
  };
}
