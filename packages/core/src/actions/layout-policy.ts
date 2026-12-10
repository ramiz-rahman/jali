/**
 * How a change that closes panes, brings closed ones back, opens a link or leaves for another layout lands: the free
 * layout's way (`FREE`), or a curated page's, whose engine (page/definition.ts `PageEngine`) has the same hooks. `policyOf`
 * picks one per snapshot, so a close, an undo, a link or a preset never asks which it is on.
 */
import * as core from "../layout/engine";
import { closeMany } from "../layout/ops/close";
import type { Edge, Layout, NodeId, ObjectRef, ViewState } from "../layout/types";
import type { Snapshot } from "../state/commit/outcome";
import type { PageClosing, PageOpening } from "../page/definition";
import type { UiState } from "../state/types";

/** A layout and its view, as a change leaves them. */
export interface Placed {
  layout: Layout;
  view: ViewState;
}

/** Where focus ends after a close, and (a page) whether the panes that stay keep their sizes. */
export interface ClosingOptions {
  keepSizes?: boolean | undefined;
  focus?: NodeId | undefined;
}

export interface LayoutPolicy {
  /** Closing `ids` (or the one pane of a `"close"`), as one change with one undo entry; `focus` is where focus ends.
   *  A page sends its views back to its tabs instead of closing them, and may refuse. */
  closing(
    x: Snapshot,
    ids: readonly NodeId[],
    kind: "close" | "closeOthers",
    o?: ClosingOptions,
  ): PageClosing;
  /** The panes an undo put back (`keep`) in `placed`: a page sends the views they would fold back to its tabs. */
  restored(x: Snapshot, placed: Placed, keep: NodeId[]): Placed;
  /** How a link from `source` opens (`openBeside` asks, and does what it says). Only a page has a say. */
  opening?(x: Snapshot, source: NodeId, ref: ObjectRef, edge?: Edge): PageOpening;
  /** What leaving for another layout keeps (a preset, `setLayout`, a link to a free layout). Only a page is left. */
  leaving?(x: Snapshot): Partial<UiState>;
}

/** The free layout's: what closes closes, and what an undo puts back stays where it lands. */
const FREE: LayoutPolicy = {
  closing({ s, ctx }, ids, kind, o = {}) {
    const view = core.tree.unzoom(s.view);
    const r =
      kind === "close"
        ? core.close(s.layout, view, ids[0]!, ctx)
        : closeMany(s.layout, view, [...ids], ctx, kind);
    // Focus goes to a pane on screen: a tab behind another (Close tabs after a tab not shown) has its tab chosen.
    return o.focus
      ? {
          ...r,
          layout: core.reveal(r.layout, o.focus, ctx),
          view: core.focus(r.view, o.focus, ctx),
        }
      : r;
  },
  restored: (_x, placed) => placed,
};

/** The policy for `x`: its curated page's while one is open, else the free layout's. */
export const policyOf = (x: Snapshot): LayoutPolicy => (x.s.page && x.env.pageEngine) || FREE;
