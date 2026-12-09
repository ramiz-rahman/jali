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

/** Horizontal content inset `{ left, right }` for a side-dock candidate's kept slots. */
function sideInsetOf(
  kept: readonly { c: EdgeCandidate; size: number }[],
  inset: number,
  gap: number,
): { left: number; right: number } {
  let left = 0;
  let right = 0;
  for (const { c, size } of kept) {
    if (c.edge === "left") left = inset + size + gap;
    else if (c.edge === "right") right = inset + size + gap;
  }
  return { left, right };
}

const sideInsetKey = (
  kept: readonly { c: EdgeCandidate; size: number }[],
  inset: number,
  gap: number,
) => {
  const s = sideInsetOf(kept, inset, gap);
  return `${s.left},${s.right}`;
};

function twoSideCandidates(
  a: { c: EdgeCandidate; size: number },
  b: { c: EdgeCandidate; size: number },
  left: EdgeCandidate | undefined,
  avail: number,
  gap: number,
  extraL: number,
  extraR: number,
): AxisFit[] {
  const out: AxisFit[] = [];
  if (a.size > a.c.min || b.size > b.c.min) {
    out.push({
      kept: [
        { c: a.c, size: a.c.min },
        { c: b.c, size: b.c.min },
      ],
      floated: [],
    });
  }
  const [primary, secondary] = a.c.order >= b.c.order ? [a.c, b.c] : [b.c, a.c];
  const pOne = fitOne(primary, avail - (primary === left ? extraL : extraR), gap);
  if (pOne.kept.length) {
    out.push({ kept: pOne.kept, floated: [secondary] });
    if (pOne.kept[0]!.size > primary.min)
      out.push({ kept: [{ c: primary, size: primary.min }], floated: [secondary] });
  }
  out.push({ kept: [], floated: [primary, secondary] });
  return out;
}

/** Ordered side-dock candidates in "the work wins" order: desired width -> minimum width -> floated. */
function sideCandidates(
  left: EdgeCandidate | undefined,
  right: EdgeCandidate | undefined,
  avail: number,
  gap: number,
  extraL: number,
  extraR: number,
): AxisFit[] {
  const first = fitPair(left, right, avail, gap, extraL, extraR);
  if (!first.kept.length) return [first];
  if (first.kept.length === 1) {
    const only = first.kept[0]!;
    return [
      first,
      ...(only.size > only.c.min
        ? [{ kept: [{ c: only.c, size: only.c.min }], floated: first.floated }]
        : []),
      { kept: [], floated: [...first.floated, only.c] },
    ];
  }
  const [a, b] = first.kept as [
    { c: EdgeCandidate; size: number },
    { c: EdgeCandidate; size: number },
  ];
  return [first, ...twoSideCandidates(a, b, left, avail, gap, extraL, extraR)];
}

/** Pick the first side-dock candidate whose probed header height leaves the layout at least its height minimum. */
function pickSideFit(
  candidates: readonly AxisFit[],
  sideHeights: Readonly<Record<string, number>> | undefined,
  availHeight: number,
  declaredH: number,
  inset: number,
  gap: number,
): { fit: AxisFit; height?: number } {
  if (!sideHeights || candidates.length <= 1) return { fit: candidates[0]! };
  let sawAny = false;
  for (const cand of candidates) {
    const h = sideHeights[sideInsetKey(cand.kept, inset, gap)];
    if (h === undefined) continue;
    sawAny = true;
    if (availHeight >= Math.max(h, declaredH)) return { fit: cand, height: h };
  }
  if (!sawAny) return { fit: candidates[0]! };
  const last = candidates.at(-1)!;
  const h = sideHeights[sideInsetKey(last.kept, inset, gap)];
  return { fit: last, ...(h !== undefined ? { height: h } : {}) };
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

/** Ordered `{ left, right }` content-inset candidates for DockFrame to probe header height before paint. */
export function sideProbeInsets(
  defs: readonly DockDefinition[],
  state: DocksState,
  s: UiState,
  env: Env,
  area: { width: number; height: number },
  rail: { left: number; right: number },
): readonly { left: number; right: number }[] {
  if (!s.page) return [];
  const phoneBelow = env.phone?.below ?? PHONE_BELOW;
  if (area.width > 0 && area.width < phoneBelow) return [];
  const { edges } = collectEdgeCandidates(defs, state, area, env);
  if (!edges.left && !edges.right) return [];
  const { inset, gap } = env.spacing;
  const dw = Math.max(0, env.page?.chrome?.width ?? 0);
  const minW = layoutMinimum(s, env).width + Math.max(rail.left + rail.right, dw);
  const cands = sideCandidates(
    edges.left,
    edges.right,
    area.width - minW,
    gap,
    rail.left > 0 ? inset : 0,
    rail.right > 0 ? inset : 0,
  );
  if (cands.length <= 1) return [];
  const seen = new Set<string>();
  const probes: { left: number; right: number }[] = [];
  for (const c of cands) {
    const p = sideInsetOf(c.kept, inset, gap);
    const k = `${p.left},${p.right}`;
    if (!seen.has(k)) {
      seen.add(k);
      probes.push(p);
    }
  }
  return probes;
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
  const sideExtra = (on: boolean) => (s.page && on ? inset : 0);
  const cands = sideCandidates(
    edges.left,
    edges.right,
    area.width - minW,
    gap,
    sideExtra(chrome.sides.left),
    sideExtra(chrome.sides.right),
  );
  const picked = s.page
    ? pickSideFit(
        cands,
        s.pageChrome?.sideHeights,
        area.height - minLayout.height,
        chrome.declaredHeight,
        inset,
        gap,
      )
    : { fit: cands[0]! };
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

  const { edges, explicitFloat } = collectEdgeCandidates(defs, state, area, env);
  const chrome = pageChromeOf(s, env);
  const { sideFit, barFit, room } = solveAxes(edges, s, env, area, chrome);
  const placed = placeSlots([...sideFit.kept, ...barFit.kept], area, gap);
  const floating = pickFloating(
    defs,
    state,
    explicitFloat,
    [...sideFit.floated, ...barFit.floated],
    area,
    env,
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
