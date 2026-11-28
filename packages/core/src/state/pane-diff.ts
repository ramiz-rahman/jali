/**
 * What a new layout does to the panes: which go, and which stay but show another object. The commit asks it several
 * times for one change (the host's `beforeClose`, unsaved work, the per-pane records) and the events once more, so it
 * is worked out once per pair of layouts.
 */
import * as core from "../layout/engine";
import { sameRef } from "../layout/ops/ref";
import type { Layout, NodeId, PaneNode } from "../layout/types";

export interface PaneDiff {
  /** Every pane of the layout before, by id, in tree order. */
  before: ReadonlyMap<NodeId, PaneNode>;
  /** Every pane of the layout after, by id, in tree order. */
  after: ReadonlyMap<NodeId, PaneNode>;
  /** Panes before with no pane of their id after, in tree order. */
  removed: readonly PaneNode[];
  /** Panes in both that show another object after. */
  replaced: ReadonlySet<NodeId>;
  /** Panes before that are removed or show another object after, in tree order: their content unmounts. */
  leaving: readonly PaneNode[];
}

const byId = (layout: Layout) => new Map(core.tree.panes(layout.root).map((p) => [p.id, p]));

const diffs = /* @__PURE__ */ new WeakMap<Layout, WeakMap<Layout, PaneDiff>>();

/** What `after` does to the panes of `before`. The same object for the same pair. */
export function paneDiff(before: Layout, after: Layout): PaneDiff {
  let from = diffs.get(before);
  const known = from?.get(after);
  if (known) return known;
  const was = byId(before),
    now = byId(after);
  const replaced = new Set<NodeId>();
  for (const [id, p] of now) {
    const a = was.get(id);
    if (a && !sameRef(a.ref, p.ref)) replaced.add(id);
  }
  const removed: PaneNode[] = [],
    leaving: PaneNode[] = [];
  for (const [id, p] of was) {
    if (!now.has(id)) removed.push(p);
    if (!now.has(id) || replaced.has(id)) leaving.push(p);
  }
  const diff: PaneDiff = { before: was, after: now, removed, replaced, leaving };
  if (!from) diffs.set(before, (from = new WeakMap()));
  from.set(after, diff);
  return diff;
}
