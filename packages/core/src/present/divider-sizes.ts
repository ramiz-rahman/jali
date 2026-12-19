/** Divider math, pure: the two neighbours of a divider, snap and clamp, and the divider nearest a pane. */
import * as core from "../layout/engine";
import type { DividerBox, LayoutNode, NodeId, Rect, ResolvedLayout } from "../layout/types";
import type { Model } from "../state/model";
import { messagesOf } from "../state/messages";
import { GAP } from "../tokens";

/** Keyboard resize steps: arrows, and Shift+arrows. */
/** `parentId:index`, written as data-divider on the separator (the drag finds neighbours' dividers by it). */
export const dividerKey = (d: { parentId: NodeId; index: number }) => `${d.parentId}:${d.index}`;

export const STEP = 16;
export const STEP_BIG = 64;

export const SNAP_IN = core.SNAP_IN;
export const SNAP_OUT = core.SNAP_OUT;

/** Snap to the centre with hysteresis (the layout owns the rule): in within 4px, out beyond 8px. */
export function snap(
  size: number,
  centre: number,
  wasSnapped: boolean,
): { size: number; snapped: boolean } {
  const value = core.snapToCentre(size, centre, wasSnapped);
  return { size: value, snapped: value === centre };
}

export const clampSize = (size: number, min: number, max: number) =>
  Math.max(min, Math.min(max, size));

export interface PairGeometry {
  divider: DividerBox;
  axis: "row" | "column";
  a: { ids: NodeId[]; size: number; min: number; label: string };
  b: { ids: NodeId[]; size: number; min: number; label: string };
  /** Usable length: a + b (gap excluded). */
  total: number;
}

const shownBoxesOf = new WeakMap<ResolvedLayout, Map<NodeId, Rect>>();

function shownBoxes(r: ResolvedLayout): Map<NodeId, Rect> {
  let byId = shownBoxesOf.get(r);
  if (!byId) {
    byId = new Map();
    for (const b of r.panes) if (!b.hidden) byId.set(b.id, b.rect);
    shownBoxesOf.set(r, byId);
  }
  return byId;
}

function unionOf(ids: readonly NodeId[], byId: Map<NodeId, Rect>): Rect | null {
  let x1 = Infinity,
    y1 = Infinity,
    x2 = -Infinity,
    y2 = -Infinity;
  for (const id of ids) {
    const r = byId.get(id);
    if (!r) continue;
    if (r.x < x1) x1 = r.x;
    if (r.y < y1) y1 = r.y;
    if (r.x + r.width > x2) x2 = r.x + r.width;
    if (r.y + r.height > y2) y2 = r.y + r.height;
  }
  return x1 === Infinity ? null : { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/** The two neighbours of a divider, measured from resolved pane boxes. */
export function geometryFor(
  m: Model,
  d: DividerBox,
  r: ResolvedLayout = m.resolved,
  labels?: readonly [string, string],
): PairGeometry | null {
  let idsA: NodeId[];
  let idsB: NodeId[];
  if (d.neighbours) {
    [idsA, idsB] = d.neighbours;
  } else {
    const parent = core.tree.find(m.layout.root, d.parentId);
    const split = parent && core.tree.isSplit(parent) ? parent : undefined;
    const under = (n: LayoutNode | undefined) => (n ? core.tree.panes(n).map((p) => p.id) : []);
    idsA = under(split?.children[d.index]);
    idsB = under(split?.children[d.index + 1]);
  }
  const byId = shownBoxes(r);
  const boxA = unionOf(idsA, byId);
  const boxB = unionOf(idsB, byId);
  if (!boxA || !boxB) return null;
  const label = (ids: NodeId[]) => messagesOf(m).panes.dividerSide(ids.map((i) => m.title(i)));
  const sizeOf = (ids: NodeId[], box: Rect) =>
    r.scrollers.length > 0
      ? core.extentIn(r, ids, d.axis)
      : d.axis === "row"
        ? box.width
        : box.height;
  const sa = sizeOf(idsA, boxA);
  const sb = sizeOf(idsB, boxB);
  return {
    divider: d,
    axis: d.axis,
    // DividerBox.min/max bound the first neighbour's extent (the layout clamps with them too).
    a: { ids: idsA, size: sa, min: d.min, label: labels ? labels[0] : label(idsA) },
    b: {
      ids: idsB,
      size: sb,
      min: Math.max(0, sa + sb - d.max),
      label: labels ? labels[1] : label(idsB),
    },
    total: sa + sb,
  };
}

/** For resize mode: the divider beside a pane on its far side (the side its row ends on: the left when `rtl`), else
 *  its near side, along one axis. */
export function nearestDivider(
  m: Model,
  paneId: NodeId,
  horizontal: boolean,
  rtl = false,
): DividerBox | null {
  const box = m.resolved.panes.find((b) => b.id === paneId && !b.hidden);
  if (!box) return null;
  const p = box.rect;
  const [start, end, crossStart, crossLen] = horizontal
    ? (["x", "width", "y", "height"] as const)
    : (["y", "height", "x", "width"] as const);
  const overlaps = (d: DividerBox) =>
    d.rect[crossStart] < p[crossStart] + p[crossLen] &&
    d.rect[crossStart] + d.rect[crossLen] > p[crossStart];
  const cands = m.resolved.dividers.filter(
    (d) => d.axis === (horizontal ? "row" : "column") && overlaps(d),
  );
  const after = (d: DividerBox) => Math.abs(d.rect[start] - (p[start] + p[end])) <= GAP;
  const before = (d: DividerBox) => Math.abs(d.rect[start] + d.rect[end] - p[start]) <= GAP;
  const [far, near] = rtl ? [before, after] : [after, before];
  return cands.find(far) ?? cands.find(near) ?? null;
}
