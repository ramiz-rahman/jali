/**
 * Pure geometry and fit-order solver for docks (#100):
 *  - Side docks (`left`, `right`) run the workspace's full height and own the corners.
 *  - Top and bottom docks (`top`, `bottom`) sit between the side docks.
 *  - Multiple open docks at one edge share that edge's slot as tabs.
 *  - "The work wins": when room runs out, docks shrink down to their minimum, then float over the panes; only then do
 *    the layout's panes fold. As room returns, folded panes unfold first, then docks return to their edges.
 *  - At most one dock floats at a time; on a phone (`onePane`), open docks render as a sheet over the shown pane.
 */
import type { Edge, NodeId, Rect } from "../layout/types";
import { run as replayRun } from "../layout/fit/replay";
import { PHONE_BELOW, type Env } from "../env";
import type { UiState } from "../state/types";
import type {
  DockDefinition,
  DockDivider,
  DockEdge,
  DockRecord,
  DockSlot,
  DocksLayout,
  DocksState,
  EdgeInsets,
  FloatingDock,
} from "./types";

const DEFAULT_SIDE_MIN = 240;
const DEFAULT_SIDE_SIZE = 320;
const DEFAULT_BAR_MIN = 160;
const DEFAULT_BAR_SIZE = 240;
const DEFAULT_MAX_SHARE = 0.5;
const FLOAT_INSET = 16;
const FLOAT_DEFAULT_H = 420;

const isSideEdge = (edge: DockEdge): boolean => edge === "left" || edge === "right";

/** Resolve a size metric: numbers in (0, 1] are a share of `axis`, numbers > 1 are CSS pixels. */
function resolveMetric(value: number | undefined, axis: number, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return fallback;
  return value <= 1 ? Math.round(value * axis) : Math.round(value);
}

/** Axis bounds (min, default, max in pixels) for a dock along `edge` in `area`. */
export function dockBounds(
  def: DockDefinition,
  edge: DockEdge,
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
): { min: number; def: number; max: number } {
  const side = isSideEdge(edge);
  const axis = side ? area.width : area.height;
  const kind = env.kinds.get(def.ref.kind);
  const kindMin = side ? kind?.width?.min : kind?.height?.min;
  const kindPref = side ? kind?.width?.comfortable : kind?.height?.comfortable;
  const min = resolveMetric(
    def.size.min,
    axis,
    kindMin ?? (side ? DEFAULT_SIDE_MIN : DEFAULT_BAR_MIN),
  );
  const rawMax = resolveMetric(
    def.size.max ?? DEFAULT_MAX_SHARE,
    axis,
    Math.round(axis * DEFAULT_MAX_SHARE),
  );
  const max = Math.max(min, Math.min(axis, rawMax));
  const preferred = resolveMetric(
    def.size.default,
    axis,
    kindPref ?? (side ? DEFAULT_SIDE_SIZE : DEFAULT_BAR_SIZE),
  );
  return { min, def: Math.max(min, Math.min(max, preferred)), max };
}

/** Clamp a dock's requested pixel size to its axis bounds. */
export function clampDockSize(
  def: DockDefinition,
  edge: DockEdge,
  size: number | undefined,
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
): number {
  const b = dockBounds(def, edge, area, env);
  return size === undefined ? b.def : Math.max(b.min, Math.min(b.max, Math.round(size)));
}

interface EdgeCandidate {
  edge: DockEdge;
  panes: NodeId[];
  active: NodeId;
  desired: number;
  min: number;
  max: number;
  order: number;
}

function fitOne(
  c: EdgeCandidate,
  avail: number,
  gap: number,
): { kept: { c: EdgeCandidate; size: number }[]; floated: EdgeCandidate[] } {
  if (avail >= c.min + gap)
    return { kept: [{ c, size: Math.min(c.desired, avail - gap) }], floated: [] };
  return { kept: [], floated: [c] };
}

function fitBoth(
  a: EdgeCandidate,
  b: EdgeCandidate,
  bothAvail: number,
  gap: number,
): { kept: { c: EdgeCandidate; size: number }[]; floated: EdgeCandidate[] } | null {
  const minBoth = a.min + b.min + gap * 2;
  if (bothAvail >= a.desired + b.desired + gap * 2) {
    return {
      kept: [
        { c: a, size: a.desired },
        { c: b, size: b.desired },
      ],
      floated: [],
    };
  }
  if (bothAvail < minBoth) return null;
  const extra = bothAvail - minBoth;
  const slackA = Math.max(0, a.desired - a.min);
  const totalSlack = slackA + Math.max(0, b.desired - b.min) || 1;
  const addA = Math.round((extra * slackA) / totalSlack);
  return {
    kept: [
      { c: a, size: a.min + addA },
      { c: b, size: b.min + (extra - addA) },
    ],
    floated: [],
  };
}

/** Fit up to two opposing edge slots (`a` and `b`) into `avail` pixels along one axis without forcing layout folds.
 *  `leadExtra`: extra inset consumed when the leading edge (`a`) sits outside page chrome (Rail / Header). */
function fitPair(
  a: EdgeCandidate | undefined,
  b: EdgeCandidate | undefined,
  avail: number,
  gap: number,
  leadExtra = 0,
): { kept: { c: EdgeCandidate; size: number }[]; floated: EdgeCandidate[] } {
  if (!a && !b) return { kept: [], floated: [] };
  if (!b) return fitOne(a!, avail - leadExtra, gap);
  if (!a) return fitOne(b, avail, gap);
  const both = fitBoth(a, b, avail - leadExtra, gap);
  if (both) return both;
  // Not enough room for both: keep the more recently interacted edge if it fits alone; float the rest.
  const [primary, secondary] = a.order >= b.order ? [a, b] : [b, a];
  const one = fitOne(primary, primary === a ? avail - leadExtra : avail, gap);
  return { kept: one.kept, floated: [...one.floated, secondary] };
}

function edgeCandidate(
  edge: DockEdge,
  list: readonly { def: DockDefinition; rec: DockRecord }[],
  chosen: NodeId | undefined,
  area: { width: number; height: number },
  env: Env,
): EdgeCandidate {
  const activeEntry =
    list.find((e) => e.def.id === chosen) ??
    list.reduce((best, cur) => (cur.rec.order > best.rec.order ? cur : best));
  const b = dockBounds(activeEntry.def, edge, area, env);
  return {
    edge,
    panes: list.map((e) => e.def.id),
    active: activeEntry.def.id,
    desired: clampDockSize(activeEntry.def, edge, activeEntry.rec.size, area, env),
    min: b.min,
    max: b.max,
    order: Math.max(...list.map((e) => e.rec.order)),
  };
}

function buildEdgeMap(
  grouped: Partial<Record<DockEdge, { def: DockDefinition; rec: DockRecord }[]>>,
  active: DocksState["active"],
  area: { width: number; height: number },
  env: Env,
): Partial<Record<DockEdge, EdgeCandidate>> {
  const edges: Partial<Record<DockEdge, EdgeCandidate>> = {};
  for (const edge of ["left", "right", "top", "bottom"] as const) {
    const list = grouped[edge];
    if (list?.length) edges[edge] = edgeCandidate(edge, list, active[edge], area, env);
  }
  return edges;
}

/** Collect open edge candidates grouped by edge, preserving declaration order for tabs. */
function collectEdgeCandidates(
  defs: readonly DockDefinition[],
  state: DocksState,
  area: { width: number; height: number },
  env: Env,
): {
  edges: Partial<Record<DockEdge, EdgeCandidate>>;
  explicitFloat: { def: DockDefinition; rec: DockRecord }[];
  poppedOut: NodeId[];
} {
  const grouped: Partial<Record<DockEdge, { def: DockDefinition; rec: DockRecord }[]>> = {};
  const explicitFloat: { def: DockDefinition; rec: DockRecord }[] = [];
  const poppedOut: NodeId[] = [];
  for (const def of defs) {
    const rec = state.byId[def.id];
    if (!rec?.open) continue;
    if (rec.poppedOut) poppedOut.push(def.id);
    else if (rec.at === "float") explicitFloat.push({ def, rec });
    else (grouped[rec.at] ??= []).push({ def, rec });
  }
  return { edges: buildEdgeMap(grouped, state.active, area, env), explicitFloat, poppedOut };
}

/** Floating box rect for `def`, clamped inside `area`. */
export function floatingRect(
  def: DockDefinition,
  rec: DockRecord,
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
): Rect {
  const b = dockBounds(def, "right", area, env);
  const width = Math.min(Math.max(120, area.width - FLOAT_INSET * 2), rec.size ?? b.def);
  const height = Math.min(
    Math.max(140, area.height - FLOAT_INSET * 2),
    Math.max(dockBounds(def, "bottom", area, env).min, FLOAT_DEFAULT_H),
  );
  const maxX = Math.max(0, area.width - width);
  const maxY = Math.max(0, area.height - height);
  const defaultX = rec.at === "left" ? FLOAT_INSET : Math.max(0, area.width - width - FLOAT_INSET);
  const defaultY = Math.min(maxY, FLOAT_INSET);
  const x = rec.floatAt ? Math.max(0, Math.min(maxX, Math.round(rec.floatAt.x))) : defaultX;
  const y = rec.floatAt ? Math.max(0, Math.min(maxY, Math.round(rec.floatAt.y))) : defaultY;
  return { x, y, width, height };
}

/** Minimum room `{ width, height }` the layout's active panes need without folding. */
function layoutMinimum(s: UiState, env: Env): { width: number; height: number } {
  const kinds = env.kinds.registry();
  const gap = env.spacing.gap;
  const projected = replayRun(s.layout, { width: 0, height: 0, gap, kinds }, []);
  return projected.full.root.bounds;
}

function resolvePhoneSheet(
  openNonPopped: readonly DockDefinition[],
  state: DocksState,
  area: { width: number; height: number },
  poppedOut: readonly NodeId[],
  zoomed: NodeId | null,
): DocksLayout {
  const active = openNonPopped.length
    ? openNonPopped.reduce((best, cur) =>
        (state.byId[cur.id]?.order ?? 0) > (state.byId[best.id]?.order ?? 0) ? cur : best,
      )
    : null;
  return {
    middle: { x: 0, y: 0, width: area.width, height: area.height },
    slots: [],
    dividers: [],
    floating: null,
    sheet: active ? { id: active.id, panes: openNonPopped.map((d) => d.id) } : null,
    poppedOut,
    zoomed,
  };
}

interface PlacedSlots {
  middle: Rect;
  slots: DockSlot[];
  dividers: DockDivider[];
}

function slotGeometry(
  edge: DockEdge,
  size: number,
  area: { width: number; height: number },
  middle: Rect,
  gap: number,
): { rect: Rect; divRect: Rect; orientation: "vertical" | "horizontal" } {
  if (edge === "left") {
    return {
      rect: { x: 0, y: 0, width: size, height: area.height },
      divRect: { x: size, y: 0, width: gap, height: area.height },
      orientation: "vertical",
    };
  }
  if (edge === "right") {
    const rx = area.width - size;
    return {
      rect: { x: rx, y: 0, width: size, height: area.height },
      divRect: { x: rx - gap, y: 0, width: gap, height: area.height },
      orientation: "vertical",
    };
  }
  if (edge === "top") {
    return {
      rect: { x: middle.x, y: 0, width: middle.width, height: size },
      divRect: { x: middle.x, y: size, width: middle.width, height: gap },
      orientation: "horizontal",
    };
  }
  const by = area.height - size;
  return {
    rect: { x: middle.x, y: by, width: middle.width, height: size },
    divRect: { x: middle.x, y: by - gap, width: middle.width, height: gap },
    orientation: "horizontal",
  };
}

function placeSlots(
  kept: readonly { c: EdgeCandidate; size: number }[],
  area: { width: number; height: number },
  gap: number,
): PlacedSlots {
  const used = (edge: DockEdge) => {
    const found = kept.find((k) => k.c.edge === edge);
    return found ? found.size + gap : 0;
  };
  const leftUsed = used("left");
  const topUsed = used("top");
  const middle: Rect = {
    x: leftUsed,
    y: topUsed,
    width: Math.max(0, area.width - leftUsed - used("right")),
    height: Math.max(0, area.height - topUsed - used("bottom")),
  };
  const slots: DockSlot[] = [];
  const dividers: DockDivider[] = [];
  for (const { c, size } of kept) {
    const g = slotGeometry(c.edge, size, area, middle, gap);
    slots.push({
      edge: c.edge,
      rect: g.rect,
      panes: c.panes,
      active: c.active,
      size,
      min: c.min,
      max: c.max,
    });
    dividers.push({
      edge: c.edge,
      dockId: c.active,
      orientation: g.orientation,
      rect: g.divRect,
      value: size,
      min: c.min,
      max: c.max,
    });
  }
  return { middle, slots, dividers };
}

function pickFloating(
  defs: readonly DockDefinition[],
  state: DocksState,
  explicitFloat: readonly { def: DockDefinition; rec: DockRecord }[],
  forcedEdges: readonly EdgeCandidate[],
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
): FloatingDock | null {
  const candidates = [
    ...explicitFloat.map((e) => ({ ...e, forced: false })),
    ...forcedEdges.flatMap((c) =>
      c.panes.map((id) => ({
        def: defs.find((d) => d.id === id)!,
        rec: state.byId[id]!,
        forced: true,
      })),
    ),
  ];
  if (!candidates.length) return null;
  const winner = candidates.reduce((best, cur) => (cur.rec.order > best.rec.order ? cur : best));
  const ids = new Set(candidates.map((c) => c.def.id));
  const panes = defs.filter((d) => ids.has(d.id)).map((d) => d.id);
  return {
    id: winner.def.id,
    panes,
    rect: floatingRect(winner.def, winner.rec, area, env),
    forced: winner.forced,
  };
}

/**
 * Measured chrome for the active curated page, with `definePage({ chrome })` as an optional floor.
 * `hasLeft` / `hasTop` report whether chrome sits between a left/top dock and `<Panes>` (e.g. Rail or Header+Tabs).
 */
export function pageChromeOf(
  s: UiState,
  env: Env,
): { width: number; height: number; hasLeft: boolean; hasTop: boolean } {
  if (!s.page) return { width: 0, height: 0, hasLeft: false, hasTop: false };
  const d = env.page?.chrome;
  const dw = Math.max(0, d?.width ?? 0);
  const dh = Math.max(0, d?.height ?? 0);
  const m = s.pageChrome;
  return {
    width: Math.max(m?.width ?? 0, dw),
    height: Math.max(m?.height ?? 0, dh),
    hasLeft: m ? m.width > 0 : dw > 0,
    hasTop: m ? m.height > 0 : dh > 0,
  };
}

const contentEdge = (size: number | undefined, inset: number, gap: number) =>
  size !== undefined ? inset + size + gap : 0;

/**
 * Curated-page content box offsets inside `.jali-dock-frame` and `<Panes>` padding on each side.
 * Computed in one place in core so CSS and the solver agree to the pixel: the outer inset is counted once,
 * and a pane sits `gap` from an adjacent dock (the same as from another pane).
 */
function pageBoxes(
  slots: readonly { edge: DockEdge; size: number }[],
  hasLeft: boolean,
  hasTop: boolean,
  inset: number,
  gap: number,
): { contentInset: EdgeInsets; paneInset: EdgeInsets } {
  const byEdge: Partial<Record<DockEdge, number>> = {};
  for (const sl of slots) byEdge[sl.edge] = sl.size;
  return {
    contentInset: {
      left: contentEdge(byEdge.left, inset, gap),
      top: contentEdge(byEdge.top, inset, gap),
      right: contentEdge(byEdge.right, inset, gap),
      bottom: contentEdge(byEdge.bottom, inset, gap),
    },
    paneInset: {
      left: byEdge.left !== undefined && !hasLeft ? 0 : inset,
      top: byEdge.top !== undefined && !hasTop ? 0 : inset,
      right: byEdge.right !== undefined ? 0 : inset,
      bottom: byEdge.bottom !== undefined ? 0 : inset,
    },
  };
}

/** Resolve all docks' positions, splitters, floating/sheet state, and the layout's remaining middle rect. */
export function resolveDocks(
  defs: readonly DockDefinition[],
  state: DocksState,
  s: UiState,
  env: Env,
): DocksLayout {
  const area = s.pageArea ?? s.area;
  const { inset, gap } = env.spacing;
  const openNonPopped = defs.filter((d) => state.byId[d.id]?.open && !state.byId[d.id]?.poppedOut);
  const poppedOut = defs
    .filter((d) => state.byId[d.id]?.open && state.byId[d.id]?.poppedOut)
    .map((d) => d.id);
  const zoomedId = s.view.zoomed;
  const zoomed = openNonPopped.some((d) => d.id === zoomedId) ? zoomedId! : null;

  const phoneBelow = env.phone?.below ?? PHONE_BELOW;
  if (area.width > 0 && area.width < phoneBelow) {
    const sheet = resolvePhoneSheet(openNonPopped, state, area, poppedOut, null);
    return s.page ? { ...sheet, ...pageBoxes([], false, false, inset, gap) } : sheet;
  }

  const { edges, explicitFloat } = collectEdgeCandidates(defs, state, area, env);
  const minLayout = layoutMinimum(s, env);
  const chrome = pageChromeOf(s, env);
  const minW = minLayout.width + chrome.width;
  const minH = minLayout.height + chrome.height;
  // Two-pass solve: side docks against widths first (rail width doesn't depend on docks), then top/bottom against
  // the header-and-tabs height measured at the settled width.
  const sideFit = fitPair(
    edges.left,
    edges.right,
    area.width - minW,
    gap,
    s.page && chrome.hasLeft ? inset : 0,
  );
  const barFit = fitPair(
    edges.top,
    edges.bottom,
    area.height - minH,
    gap,
    s.page && chrome.hasTop ? inset : 0,
  );
  const placed = placeSlots([...sideFit.kept, ...barFit.kept], area, gap);
  const floating = pickFloating(
    defs,
    state,
    explicitFloat,
    [...sideFit.floated, ...barFit.floated],
    area,
    env,
  );
  const room = {
    width: area.width - minW - gap,
    height: area.height - minH - gap,
  };
  const boxes = s.page ? pageBoxes(placed.slots, chrome.hasLeft, chrome.hasTop, inset, gap) : {};
  return { ...placed, floating, sheet: null, poppedOut, zoomed, room, ...boxes };
}

/** Screen-order focus list: left -> top -> layout panes -> bottom -> right -> floating/sheet. */
export function dockFocusOrder(resolved: DocksLayout, layoutVisible: readonly NodeId[]): NodeId[] {
  const at = (edge: Edge) => resolved.slots.find((sl) => sl.edge === edge)?.active;
  const order: NodeId[] = [];
  const l = at("left");
  const t = at("top");
  const b = at("bottom");
  const r = at("right");
  if (l) order.push(l);
  if (t) order.push(t);
  order.push(...layoutVisible);
  if (b) order.push(b);
  if (r) order.push(r);
  if (resolved.floating) order.push(resolved.floating.id);
  if (resolved.sheet) order.push(resolved.sheet.id);
  return order;
}

function focusBoxesOf(
  resolved: DocksLayout,
  layoutBoxes: ReadonlyMap<NodeId, Rect>,
  layoutOrigin?: { x: number; y: number },
): Map<NodeId, Rect> {
  const boxes = new Map<NodeId, Rect>();
  const ox = layoutOrigin ? layoutOrigin.x : resolved.middle.x;
  const oy = layoutOrigin ? layoutOrigin.y : resolved.middle.y;
  for (const [id, r] of layoutBoxes) {
    boxes.set(id, { x: r.x + ox, y: r.y + oy, width: r.width, height: r.height });
  }
  for (const sl of resolved.slots) boxes.set(sl.active, sl.rect);
  if (resolved.floating) boxes.set(resolved.floating.id, resolved.floating.rect);
  return boxes;
}

function directionScore(dx: number, dy: number, dir: Edge): number | null {
  const primary = dir === "left" ? -dx : dir === "right" ? dx : dir === "top" ? -dy : dy;
  if (primary <= 1) return null;
  const cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
  return primary + cross * 2;
}

/** Find the nearest target in `dir` across both layout panes (at their measured page offset) and docked slots. */
export function dockFocusDirection(
  resolved: DocksLayout,
  from: NodeId,
  dir: Edge,
  layoutBoxes: ReadonlyMap<NodeId, Rect>,
  layoutOrigin?: { x: number; y: number },
): NodeId | undefined {
  const boxes = focusBoxesOf(resolved, layoutBoxes, layoutOrigin);
  const cur = boxes.get(from);
  if (!cur) return undefined;
  const cx = cur.x + cur.width / 2;
  const cy = cur.y + cur.height / 2;
  let bestId: NodeId | undefined;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const [id, r] of boxes) {
    if (id === from) continue;
    const score = directionScore(r.x + r.width / 2 - cx, r.y + r.height / 2 - cy, dir);
    if (score !== null && score < bestScore) {
      bestScore = score;
      bestId = id;
    }
  }
  return bestId;
}
