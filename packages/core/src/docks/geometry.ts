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
  DockBounds,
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

const isSideEdge = (edge: DockEdge): boolean => edge === "left" || edge === "right";

/** Resolve a size metric: numbers in (0, 1] are a share of `axis`, numbers > 1 are CSS pixels. */
function resolveMetric(value: number | undefined, axis: number, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return fallback;
  return value <= 1 ? Math.round(value * axis) : Math.round(value);
}

/** One of a dock's two axes. */
export type DockAxis = "width" | "height";

/** Both axes, width first. */
export const AXES: readonly DockAxis[] = ["width", "height"];

/** The axis a dock sizes along at `edge`: its width at the left or right, its height at the top or bottom. */
export const axisOf = (edge: DockEdge): DockAxis => (isSideEdge(edge) ? "width" : "height");

/** Jali's bounds for an axis a dock and its kind leave unset: a side dock's width, a top or bottom dock's height. */
const AXIS_DEFAULTS: Readonly<Record<DockAxis, { min: number; size: number }>> = {
  width: { min: DEFAULT_SIDE_MIN, size: DEFAULT_SIDE_SIZE },
  height: { min: DEFAULT_BAR_MIN, size: DEFAULT_BAR_SIZE },
};

/** Bounds (min, default, max in pixels) of a dock's `axis` in `area`. */
function axisBounds(
  def: DockDefinition,
  axis: DockAxis,
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
): { min: number; def: number; max: number } {
  const room = area[axis];
  const kind = env.kinds.get(def.ref.kind)?.[axis];
  const own: DockBounds = def.size[axis] ?? {};
  const fallback = AXIS_DEFAULTS[axis];
  const min = resolveMetric(own.min, room, kind?.min ?? fallback.min);
  const rawMax = resolveMetric(
    own.max ?? DEFAULT_MAX_SHARE,
    room,
    Math.round(room * DEFAULT_MAX_SHARE),
  );
  const max = Math.max(min, Math.min(room, rawMax));
  const preferred = resolveMetric(own.default, room, kind?.comfortable ?? fallback.size);
  return { min, def: Math.max(min, Math.min(max, preferred)), max };
}

/** Bounds of a dock at `edge`: its width's at the left or right, its height's at the top or bottom. */
export const dockBounds = (
  def: DockDefinition,
  edge: DockEdge,
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
) => axisBounds(def, axisOf(edge), area, env);

/** A dock's size on `axis`: `size` clamped to its bounds, or its default when the person gave it none. */
export function clampAxis(
  def: DockDefinition,
  axis: DockAxis,
  size: number | undefined,
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
): number {
  const b = axisBounds(def, axis, area, env);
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

interface AxisFit {
  kept: { c: EdgeCandidate; size: number }[];
  floated: EdgeCandidate[];
}

function fitOne(c: EdgeCandidate, avail: number, gap: number): AxisFit {
  if (avail >= c.min + gap)
    return { kept: [{ c, size: Math.min(c.desired, avail - gap) }], floated: [] };
  return { kept: [], floated: [c] };
}

function fitBoth(
  a: EdgeCandidate,
  b: EdgeCandidate,
  bothAvail: number,
  gap: number,
): AxisFit | null {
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
 *  `extraA`/`extraB`: extra inset consumed when that edge sits outside page chrome (e.g. Rail on left in LTR, right in RTL). */
function fitPair(
  a: EdgeCandidate | undefined,
  b: EdgeCandidate | undefined,
  avail: number,
  gap: number,
  extraA = 0,
  extraB = 0,
): AxisFit {
  if (!a && !b) return { kept: [], floated: [] };
  if (!b) return fitOne(a!, avail - extraA, gap);
  if (!a) return fitOne(b, avail - extraB, gap);
  const both = fitBoth(a, b, avail - extraA - extraB, gap);
  if (both) return both;
  // Not enough room for both: keep the more recently interacted edge if it fits alone; float the rest.
  const [primary, secondary] = a.order >= b.order ? [a, b] : [b, a];
  const one = fitOne(primary, avail - (primary === a ? extraA : extraB), gap);
  return { kept: one.kept, floated: [...one.floated, secondary] };
}

function scalePair(
  a: EdgeCandidate,
  b: EdgeCandidate,
  total: number,
): [{ c: EdgeCandidate; size: number }, { c: EdgeCandidate; size: number }] {
  const extra = total - (a.min + b.min);
  const slackA = Math.max(0, a.desired - a.min);
  const totalSlack = slackA + Math.max(0, b.desired - b.min) || 1;
  const addA = Math.round((extra * slackA) / totalSlack);
  return [
    { c: a, size: a.min + addA },
    { c: b, size: b.min + (extra - addA) },
  ];
}

function monotonicBound(
  heights: Readonly<Record<number, number>>,
  w: number,
  limit: number,
): { fits: boolean; height: number } | undefined {
  let fit = Number.POSITIVE_INFINITY;
  let fail = -1;
  for (const key in heights) {
    const kw = Number(key);
    const kh = heights[key]!;
    if (kw <= w && kh <= limit) fit = Math.min(fit, kh);
    if (kw >= w && kh > limit) fail = Math.max(fail, kh);
  }
  if (fit < Number.POSITIVE_INFINITY) return { fits: true, height: fit };
  return fail >= 0 ? { fits: false, height: fail } : undefined;
}

/**
 * Look up chrome height at content width `w` using monotonicity: narrowing the content box can only keep or increase
 * header height. Returns `{ fits, height }` on an exact hit or monotonic bound, else `undefined`.
 */
function heightForWidth(
  heights: Readonly<Record<number, number>>,
  w: number,
  limit: number,
): { fits: boolean; height: number } | undefined {
  const exact = heights[w];
  return exact !== undefined
    ? { fits: exact <= limit, height: exact }
    : monotonicBound(heights, w, limit);
}

/** Tighten bisection `[lo, hi]` using any widths already known in `cached` so repeats across drag moves do 0 probes. */
function tightenBounds(
  min: number,
  max: number,
  baseW: number,
  limit: number,
  cached: ReadonlyMap<number, number> | undefined,
  out: Record<number, number>,
): [number, number] {
  let lo = min;
  let hi = max;
  if (!cached) return [lo, hi];
  for (const [kw, kh] of cached) {
    const s = baseW - kw;
    if (s < min || s > max) continue;
    if (kh <= limit && s > lo) {
      lo = s;
      out[kw] = kh;
    } else if (kh > limit && s < hi) {
      hi = s;
      out[kw] = kh;
    }
  }
  return [lo, hi];
}

/** Bisect `[min, max]` for the largest dock size (or combined size) whose probed header height `<= limit`. */
function bisectSize(
  min: number,
  max: number,
  baseW: number,
  limit: number,
  probe: (w: number) => number,
  out: Record<number, number>,
  cached?: ReadonlyMap<number, number>,
): number | null {
  const read = (size: number) => {
    const w = Math.max(0, baseW - size);
    const h = probe(w);
    out[w] = h;
    return h;
  };
  if (read(max) <= limit) return max;
  if (max <= min || read(min) > limit) return null;
  let [lo, hi] = tightenBounds(min, max, baseW, limit, cached, out);
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (read(mid) <= limit) lo = mid;
    else hi = mid;
  }
  read(lo);
  read(lo + 1);
  return lo;
}

function largestProbedSize(
  min: number,
  max: number,
  baseW: number,
  heights: Readonly<Record<number, number>>,
  limit: number,
  initH: number | undefined,
): { size: number; height?: number } {
  let best = min;
  let bestH = initH;
  for (const key in heights) {
    const kh = heights[key]!;
    if (kh > limit) continue;
    const s = Math.min(max, baseW - Number(key));
    if (s >= best) {
      best = s;
      bestH = kh;
    }
  }
  return { size: best, ...(bestH !== undefined ? { height: bestH } : {}) };
}

/** Pure solver counterpart of `bisectSize`: pick the largest fitting size in `[min, max]` from probed `heights`. */
function bestSizeFromHeights(
  min: number,
  max: number,
  baseW: number,
  heights: Readonly<Record<number, number>>,
  limit: number,
): { size: number; height?: number } | null {
  const atMax = heightForWidth(heights, Math.max(0, baseW - max), limit);
  if (!atMax || atMax.fits) return { size: max, ...(atMax ? { height: atMax.height } : {}) };
  const atMin = heightForWidth(heights, Math.max(0, baseW - min), limit);
  if (atMin && !atMin.fits) return null;
  return largestProbedSize(min, max, baseW, heights, limit, atMin?.height);
}

interface SideFitResult {
  fit: AxisFit;
  height?: number;
}

function sideResult(fit: AxisFit, height: number | undefined): SideFitResult {
  return height !== undefined ? { fit, height } : { fit };
}

function solveOneSide(
  only: { c: EdgeCandidate; size: number },
  floated: EdgeCandidate[],
  frameW: number,
  unit: number,
  heights: Readonly<Record<number, number>>,
  limit: number,
): SideFitResult {
  const best = bestSizeFromHeights(only.c.min, only.size, frameW - unit, heights, limit);
  if (best) return sideResult({ kept: [{ c: only.c, size: best.size }], floated }, best.height);
  return sideResult({ kept: [], floated: [...floated, only.c] }, heights[frameW]);
}

function solveTwoSides(
  a: { c: EdgeCandidate; size: number },
  b: { c: EdgeCandidate; size: number },
  edges: Partial<Record<DockEdge, EdgeCandidate>>,
  availW: number,
  extraL: number,
  extraR: number,
  frameW: number,
  heights: Readonly<Record<number, number>>,
  limit: number,
  unit: number,
  gap: number,
): SideFitResult {
  const both = bestSizeFromHeights(
    a.c.min + b.c.min,
    a.size + b.size,
    frameW - unit * 2,
    heights,
    limit,
  );
  if (both) return sideResult({ kept: scalePair(a.c, b.c, both.size), floated: [] }, both.height);
  const [primary, secondary] = a.c.order >= b.c.order ? [a.c, b.c] : [b.c, a.c];
  const pOne = fitOne(primary, availW - (primary === edges.left ? extraL : extraR), gap);
  if (pOne.kept.length) {
    const pBest = bestSizeFromHeights(
      primary.min,
      pOne.kept[0]!.size,
      frameW - unit,
      heights,
      limit,
    );
    if (pBest)
      return sideResult(
        { kept: [{ c: primary, size: pBest.size }], floated: [secondary] },
        pBest.height,
      );
  }
  return sideResult({ kept: [], floated: [primary, secondary] }, heights[frameW]);
}

/** Solve 1 or 2 side docks against probed `sideHeights`, shrinking only as far as needed (never snapping to min). */
function solveSideHeights(
  first: AxisFit,
  edges: Partial<Record<DockEdge, EdgeCandidate>>,
  availW: number,
  extraL: number,
  extraR: number,
  frameW: number,
  heights: Readonly<Record<number, number>>,
  limit: number,
  inset: number,
  gap: number,
): SideFitResult {
  const unit = inset + gap;
  if (first.kept.length === 1) {
    return solveOneSide(first.kept[0]!, first.floated, frameW, unit, heights, limit);
  }
  const [a, b] = first.kept as [
    { c: EdgeCandidate; size: number },
    { c: EdgeCandidate; size: number },
  ];
  return solveTwoSides(a, b, edges, availW, extraL, extraR, frameW, heights, limit, unit, gap);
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
    desired: clampAxis(
      activeEntry.def,
      axisOf(edge),
      activeEntry.rec.size?.[axisOf(edge)],
      area,
      env,
    ),
    min: b.min,
    max: b.max,
    order: Math.max(...list.map((e) => e.rec.order)),
  };
}

const EDGES = ["left", "right", "top", "bottom"] as const;

type DockCap = Readonly<Partial<Record<DockEdge, number>>>;

function buildEdgeMap(
  grouped: Partial<Record<DockEdge, { def: DockDefinition; rec: DockRecord }[]>>,
  active: DocksState["active"],
  area: { width: number; height: number },
  env: Env,
): Partial<Record<DockEdge, EdgeCandidate>> {
  const edges: Partial<Record<DockEdge, EdgeCandidate>> = {};
  for (const edge of EDGES) {
    const list = grouped[edge];
    if (list?.length) edges[edge] = edgeCandidate(edge, list, active[edge], area, env);
  }
  return edges;
}

/** The most room each edge may take: an edge capped below its minimum stays floating, others shrink to the cap. */
function capEdges(
  edges: Partial<Record<DockEdge, EdgeCandidate>>,
  cap: DockCap | undefined,
): EdgeCandidate[] {
  const held: EdgeCandidate[] = [];
  if (!cap) return held;
  for (const edge of EDGES) {
    const c = edges[edge];
    const most = cap[edge];
    if (!c || most === undefined) continue;
    if (most < c.min) {
      held.push(c);
      delete edges[edge];
    } else if (most < c.desired) edges[edge] = { ...c, desired: most };
  }
  return held;
}

/** Collect open edge candidates grouped by edge, preserving declaration order for tabs. */
function collectEdgeCandidates(
  defs: readonly DockDefinition[],
  state: DocksState,
  area: { width: number; height: number },
  env: Env,
  cap?: DockCap,
): {
  edges: Partial<Record<DockEdge, EdgeCandidate>>;
  held: EdgeCandidate[];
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
  const edges = buildEdgeMap(grouped, state.active, area, env);
  return { edges, held: capEdges(edges, cap), explicitFloat, poppedOut };
}

/** The cap of a page measure's hold, while the docks state and layout it was taken with are still current. */
function holdCap(s: UiState): DockCap | undefined {
  const hold = s.page ? s.pageChrome?.hold : undefined;
  return hold && hold.docks === s.docks && hold.layout === s.layout ? hold.cap : undefined;
}

/**
 * Floating box rect for `def`, clamped inside `area`: the dock's width by its height. `top` is where the panes start
 * on a curated page: a dock Jali floats for lack of room starts below it, over the panes, so it doesn't cover the
 * page's Header and tabs.
 */
export function floatingRect(
  def: DockDefinition,
  rec: DockRecord,
  area: { width: number; height: number },
  env: Pick<Env, "kinds">,
  top = 0,
): Rect {
  const width = Math.min(
    Math.max(120, area.width - FLOAT_INSET * 2),
    clampAxis(def, "width", rec.size?.width, area, env),
  );
  const height = Math.min(
    Math.max(140, area.height - top - FLOAT_INSET * 2),
    clampAxis(def, "height", rec.size?.height, area, env),
  );
  const maxX = Math.max(0, area.width - width);
  const maxY = Math.max(0, area.height - height);
  const defaultX = rec.at === "left" ? FLOAT_INSET : Math.max(0, area.width - width - FLOAT_INSET);
  const defaultY = Math.min(maxY, top + FLOAT_INSET);
  const x = rec.floatAt ? Math.max(0, Math.min(maxX, Math.round(rec.floatAt.x))) : defaultX;
  const y = rec.floatAt ? Math.max(0, Math.min(maxY, Math.round(rec.floatAt.y))) : defaultY;
  return { x, y, width, height };
}

/** Where the panes start below a curated page's chrome, for a dock floated for lack of room; 0 elsewhere. */
export function forcedFloatTop(s: UiState): number {
  return s.page && s.pageChrome ? Math.max(0, s.pageChrome.offset.y) : 0;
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
  forcedTop: number,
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
    rect: floatingRect(winner.def, winner.rec, area, env, winner.forced ? forcedTop : 0),
    forced: winner.forced,
  };
}

/**
 * Measured chrome for the active curated page, with `definePage({ chrome })` as an optional floor.
 * `hasLeft` / `hasTop` report whether chrome sits between a left/top dock and `<Panes>` (e.g. Rail or Header+Tabs).
 */
export interface PageChromeSides {
  left: boolean;
  right: boolean;
  top: boolean;
  bottom: boolean;
}

const NO_SIDES: PageChromeSides = { left: false, right: false, top: false, bottom: false };

/**
 * Measured chrome for the active curated page, with `definePage({ chrome })` as an optional floor.
 * `sides` reports which sides have chrome between a dock and `<Panes>` (RTL-aware: rail is right in RTL).
 */
export function pageChromeOf(
  s: UiState,
  env: Env,
): { width: number; height: number; declaredHeight: number; sides: PageChromeSides } {
  if (!s.page) return { width: 0, height: 0, declaredHeight: 0, sides: NO_SIDES };
  const d = env.page?.chrome;
  const dw = Math.max(0, d?.width ?? 0);
  const dh = Math.max(0, d?.height ?? 0);
  const m = s.pageChrome;
  if (m) {
    return {
      width: Math.max(m.left + m.right, dw),
      height: Math.max(m.top + m.bottom, dh),
      declaredHeight: dh,
      sides: { left: m.left > 0, right: m.right > 0, top: m.top > 0, bottom: m.bottom > 0 },
    };
  }
  const rtl = s.dir === "rtl";
  return {
    width: dw,
    height: dh,
    declaredHeight: dh,
    sides: { left: !rtl && dw > 0, right: rtl && dw > 0, top: dh > 0, bottom: false },
  };
}

const contentEdge = (size: number | undefined, inset: number, gap: number) =>
  size !== undefined ? inset + size + gap : 0;

const paneEdge = (size: number | undefined, hasChrome: boolean, inset: number) =>
  size !== undefined && !hasChrome ? 0 : inset;

/**
 * Curated-page content box offsets inside `.jali-dock-frame` and `<Panes>` padding on each side.
 * Computed in one place in core so CSS and the solver agree to the pixel: the outer inset is counted once,
 * and a pane sits `gap` from an adjacent dock (the same as from another pane).
 */
function pageBoxes(
  slots: readonly { edge: DockEdge; size: number }[],
  sides: PageChromeSides,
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
      left: paneEdge(byEdge.left, sides.left, inset),
      top: paneEdge(byEdge.top, sides.top, inset),
      right: paneEdge(byEdge.right, sides.right, inset),
      bottom: paneEdge(byEdge.bottom, sides.bottom, inset),
    },
  };
}

function probeSideLadder(
  first: AxisFit,
  edges: Partial<Record<DockEdge, EdgeCandidate>>,
  availW: number,
  extraL: number,
  extraR: number,
  frameW: number,
  limit: number,
  inset: number,
  gap: number,
  probe: (w: number) => number,
  out: Record<number, number>,
  cached?: ReadonlyMap<number, number>,
): void {
  const unit = inset + gap;
  if (first.kept.length === 1) {
    const only = first.kept[0]!;
    if (bisectSize(only.c.min, only.size, frameW - unit, limit, probe, out, cached) === null)
      out[frameW] = probe(frameW);
    return;
  }
  if (first.kept.length === 2) {
    const [a, b] = first.kept as [
      { c: EdgeCandidate; size: number },
      { c: EdgeCandidate; size: number },
    ];
    if (
      bisectSize(
        a.c.min + b.c.min,
        a.size + b.size,
        frameW - unit * 2,
        limit,
        probe,
        out,
        cached,
      ) !== null
    )
      return;
    const [primary] = a.c.order >= b.c.order ? [a.c, b.c] : [b.c, a.c];
    const pOne = fitOne(primary, availW - (primary === edges.left ? extraL : extraR), gap);
    if (
      pOne.kept.length &&
      bisectSize(primary.min, pOne.kept[0]!.size, frameW - unit, limit, probe, out, cached) !== null
    )
      return;
    out[frameW] = probe(frameW);
  }
}

function probeOpenSideMins(
  defs: readonly DockDefinition[],
  state: DocksState,
  env: Env,
  area: { width: number; height: number },
  frameW: number,
  limit: number,
  probe: (contentWidth: number) => number,
  out: Record<number, number>,
) {
  const { inset, gap } = env.spacing;
  for (const def of defs) {
    const rec = state.byId[def.id];
    if (!rec?.open || rec.poppedOut) continue;
    if (!def.places.includes("left") && !def.places.includes("right")) continue;
    const minW = dockBounds(def, "right", area, env).min;
    const wAtMin = Math.max(0, frameW - (inset + minW + gap));
    if (!heightForWidth(out, wAtMin, limit)) out[wAtMin] = probe(wAtMin);
  }
}

/**
 * Probe only the content widths needed by the side-dock solver (with bisection when desired wraps too tall)
 * and by `fitsEdge` for every open dock that can sit on a side edge (including docks floating by choice).
 */
export function probeSideDockHeights(
  defs: readonly DockDefinition[],
  state: DocksState,
  s: UiState,
  env: Env,
  area: { width: number; height: number },
  rail: { left: number; right: number },
  probe: (contentWidth: number) => number,
  cached?: ReadonlyMap<number, number>,
  cap?: DockCap,
): Readonly<Record<number, number>> | undefined {
  if (!s.page) return undefined;
  const phoneBelow = env.phone?.below ?? PHONE_BELOW;
  if (area.width > 0 && area.width < phoneBelow) return undefined;
  const { edges } = collectEdgeCandidates(defs, state, area, env, cap);
  const { inset, gap } = env.spacing;
  const frameW = area.width + inset * 2;
  const minLayout = layoutMinimum(s, env);
  const limit = area.height - minLayout.height;
  const dw = Math.max(0, env.page?.chrome?.width ?? 0);
  const availW = area.width - (minLayout.width + Math.max(rail.left + rail.right, dw));
  const out: Record<number, number> = {};

  if (edges.left || edges.right) {
    const extraL = rail.left > 0 ? inset : 0;
    const extraR = rail.right > 0 ? inset : 0;
    const first = fitPair(edges.left, edges.right, availW, gap, extraL, extraR);
    probeSideLadder(
      first,
      edges,
      availW,
      extraL,
      extraR,
      frameW,
      limit,
      inset,
      gap,
      probe,
      out,
      cached,
    );
  }
  probeOpenSideMins(defs, state, env, area, frameW, limit, probe, out);
  return Object.keys(out).length ? out : undefined;
}

/** Whether a side dock of minimum width `minSize` leaves the layout its height minimum on a curated page. */
export function sideEdgeHeightFits(s: UiState, env: Env, minSize: number): boolean {
  const heights = s.page ? s.pageChrome?.sideHeights : undefined;
  if (!heights) return true;
  const area = s.pageArea ?? s.area;
  const { inset, gap } = env.spacing;
  const wAtMin = Math.max(0, area.width + inset * 2 - (inset + minSize + gap));
  const limit = area.height - layoutMinimum(s, env).height;
  const check = heightForWidth(heights, wAtMin, limit);
  return !check || check.fits;
}

function solveAxes(
  edges: Partial<Record<DockEdge, EdgeCandidate>>,
  s: UiState,
  env: Env,
  area: { width: number; height: number },
  chrome: ReturnType<typeof pageChromeOf>,
) {
  const { inset, gap } = env.spacing;
  const minLayout = layoutMinimum(s, env);
  const minW = minLayout.width + chrome.width;
  const availW = area.width - minW;
  const sideExtra = (on: boolean) => (s.page && on ? inset : 0);
  const extraL = sideExtra(chrome.sides.left);
  const extraR = sideExtra(chrome.sides.right);
  const first = fitPair(edges.left, edges.right, availW, gap, extraL, extraR);
  const heights = s.page ? s.pageChrome?.sideHeights : undefined;
  const picked: SideFitResult =
    heights && first.kept.length
      ? solveSideHeights(
          first,
          edges,
          availW,
          extraL,
          extraR,
          area.width + inset * 2,
          heights,
          area.height - minLayout.height,
          inset,
          gap,
        )
      : { fit: first };
  const minH = minLayout.height + Math.max(picked.height ?? chrome.height, chrome.declaredHeight);
  const barFit = fitPair(
    edges.top,
    edges.bottom,
    area.height - minH,
    gap,
    sideExtra(chrome.sides.top),
    sideExtra(chrome.sides.bottom),
  );
  return {
    sideFit: picked.fit,
    barFit,
    room: { width: area.width - minW - gap, height: area.height - minH - gap },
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
    return s.page ? { ...sheet, ...pageBoxes([], NO_SIDES, inset, gap) } : sheet;
  }

  const { edges, held, explicitFloat } = collectEdgeCandidates(defs, state, area, env, holdCap(s));
  const chrome = pageChromeOf(s, env);
  const { sideFit, barFit, room } = solveAxes(edges, s, env, area, chrome);
  const placed = placeSlots([...sideFit.kept, ...barFit.kept], area, gap);
  const floating = pickFloating(
    defs,
    state,
    explicitFloat,
    [...sideFit.floated, ...barFit.floated, ...held],
    area,
    env,
    forcedFloatTop(s),
  );
  const boxes = s.page ? pageBoxes(placed.slots, chrome.sides, inset, gap) : {};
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
