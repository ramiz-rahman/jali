/**
 * The Docks engine: state transitions, personal storage, announcements, ⌘K commands, focus order and events (#100).
 * Only imported when an app imports `jali-layout/docks`, so apps without docks ship none of this code.
 */
import { positive as isPixels } from "../layout/codec/values";
import * as core from "../layout/engine";
import type { Edge, NodeId, PaneNode, ViewState } from "../layout/types";
import type { CommandDef } from "../commands/registry";
import type { Env } from "../env";
import { serviceOf } from "../features/feature";
import { own } from "../own";
import type { StoragePort } from "../ports";
import { refuse, type Change, type Outcome, type Snapshot } from "../state/commit/outcome";
import type { JaliStore } from "../state/store";
import type { DockHold, LayoutBoxMeasure, PageMeasure, UiState } from "../state/types";
import {
  AXES,
  axisOf,
  clampAxis,
  dockBounds,
  dockFocusDirection,
  dockFocusOrder,
  floatingRect,
  forcedFloatTop,
  pageChromeOf,
  probeSideDockHeights,
  resolveDocks,
  sideEdgeHeightFits,
} from "./geometry";
import type {
  DockDefinition,
  DockEdge,
  DockPlace,
  DockRecord,
  DockState,
  DocksEngine,
  DocksLayout,
  DocksState,
  JaliDocks,
} from "./types";

const sameSideHeights = (
  a: Readonly<Record<string | number, number>> | undefined,
  b: Readonly<Record<string | number, number>> | undefined,
) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

const sameEdges = (a: PageMeasure, b: PageMeasure) =>
  a.left === b.left &&
  a.right === b.right &&
  a.top === b.top &&
  a.bottom === b.bottom &&
  a.width === b.width;

const sameHold = (a: DockHold | undefined, b: DockHold | undefined) =>
  a === b ||
  (!!a && !!b && a.docks === b.docks && a.layout === b.layout && sameSideHeights(a.cap, b.cap));

const samePageChrome = (a: PageMeasure | undefined, b: PageMeasure | undefined) =>
  a === b ||
  (!!a &&
    !!b &&
    sameEdges(a, b) &&
    a.offset.x === b.offset.x &&
    a.offset.y === b.offset.y &&
    sameSideHeights(a.sideHeights, b.sideHeights) &&
    sameHold(a.hold, b.hold));

const paneBoxUnchanged = (prev: UiState, next: UiState) =>
  next.layoutBox === prev.layoutBox &&
  next.docks === prev.docks &&
  next.pageArea === prev.pageArea &&
  next.pageChrome === prev.pageChrome &&
  next.page === prev.page &&
  next.dir === prev.dir;

const insetSpan = (e: { left: number; right: number; top: number; bottom: number } | undefined) =>
  e ? { x: e.left + e.right, y: e.top + e.bottom } : { x: 0, y: 0 };

/** Only the panes' own element was measured since: what it says is newer than the page measure. */
const boxOnlyChanged = (prev: UiState, next: UiState) =>
  next.layoutBox !== prev.layoutBox &&
  next.pageChrome === prev.pageChrome &&
  next.pageArea === prev.pageArea &&
  next.docks === prev.docks;

/**
 * The panes' element on a curated page, from the page measure: the content box docks leave, less the chrome at that
 * box's width (measured, or probed before paint). This knows the new box in the same commit docks move, where the
 * element's own measure would follow a frame later; undefined when the chrome at that width isn't known.
 */
function pageLayoutBox(
  s: UiState,
  env: Env,
  contentInset: { left: number; right: number; top: number; bottom: number } | undefined,
): { width: number; height: number } | undefined {
  const pa = s.pageArea;
  const pc = s.pageChrome;
  if (!pa || !pc || pc.width === undefined) return undefined;
  const { inset } = env.spacing;
  const ci = insetSpan(contentInset);
  const cw = pa.width + inset * 2 - ci.x;
  const chromeY = cw === pc.width ? pc.top + pc.bottom : pc.sideHeights?.[cw];
  if (chromeY === undefined) return undefined;
  return { width: cw - pc.left - pc.right, height: pa.height + inset * 2 - ci.y - chromeY };
}

/** What the panes' own inset takes from their element: the docks' pane inset, or the workspace inset on each side. */
const paneSpan = (docks: DocksLayout | undefined, inset: number) =>
  docks?.paneInset ? insetSpan(docks.paneInset) : { x: inset * 2, y: inset * 2 };

/**
 * The panes' area on a curated page, less their own inset: from the page measure when it is newer than their
 * element's (`fromPage`), else from the element's box, adjusted for any change of content inset since it was read.
 */
function paneSizeOf(
  s: UiState,
  box: LayoutBoxMeasure,
  env: Env,
  docks: DocksLayout,
  fromPage: boolean,
): { width: number; height: number } {
  const pad = paneSpan(docks, env.spacing.inset);
  const span = insetSpan(docks.contentInset);
  const page = fromPage ? pageLayoutBox(s, env, docks.contentInset) : undefined;
  const width = page?.width ?? box.width + (box.spanX - span.x);
  const height = page?.height ?? box.height + (box.spanY - span.y);
  return {
    width: Math.max(0, Math.floor(width - pad.x)),
    height: Math.max(0, Math.floor(height - pad.y)),
  };
}

const measuredLayout = (
  el: HTMLElement,
  docks: DocksLayout | undefined,
  inset: number,
): {
  area: { width: number; height: number };
  layoutBox?: { width: number; height: number; spanX: number; spanY: number } | undefined;
} => {
  const pad = paneSpan(docks, inset);
  const span = insetSpan(docks?.contentInset);
  const cw = el.clientWidth;
  const ch = el.clientHeight;
  return {
    area: {
      width: Math.max(0, Math.floor(cw - pad.x)),
      height: Math.max(0, Math.floor(ch - pad.y)),
    },
    ...(cw > 0 || ch > 0
      ? { layoutBox: { width: cw, height: ch, spanX: span.x, spanY: span.y } }
      : {}),
  };
};

const STORAGE_KEY = "docks";
const isEdge = (p: unknown): p is DockEdge =>
  p === "left" || p === "right" || p === "top" || p === "bottom";
const isStoredPlace = (p: unknown): p is DockEdge | "float" => isEdge(p) || p === "float";
const isPlace = (p: unknown): p is DockPlace => isStoredPlace(p) || p === "out";

/** Fallback edge for a dock returning from floating when another dock starts floating. */
function fallbackEdge(def: DockDefinition): DockEdge {
  if (def.at !== "float") return def.at;
  return def.places.find((p): p is DockEdge => isEdge(p)) ?? "right";
}

function parseStoredMap(storage: Pick<StoragePort, "get">): Record<string, unknown> {
  try {
    const text = storage.get(STORAGE_KEY);
    if (!text) return {};
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function readFloatAt(value: unknown): { x: number; y: number } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { x, y } = value as { x?: unknown; y?: unknown };
  return typeof x === "number" && typeof y === "number" ? { x, y } : undefined;
}

function readSavedAt(
  def: DockDefinition,
  obj: Record<string, unknown> | undefined,
): DockEdge | "float" {
  return obj && isStoredPlace(obj.at) && def.places.includes(obj.at) ? obj.at : def.at;
}

/** The stored size on each axis; anything else (such as a size from before it was per axis) is dropped. */
function readSavedSize(obj: Record<string, unknown> | undefined): DockRecord["size"] {
  const s = obj?.size;
  if (!s || typeof s !== "object") return undefined;
  const { width, height } = s as { width?: unknown; height?: unknown };
  if (!isPixels(width) && !isPixels(height)) return undefined;
  return { ...(isPixels(width) ? { width } : {}), ...(isPixels(height) ? { height } : {}) };
}

/** A size `jali.docks.resize` takes: an object with a width, a height or both, each a positive number of pixels. */
function isResize(size: unknown): size is { width?: number; height?: number } {
  if (!size || typeof size !== "object") return false;
  const { width, height } = size as { width?: unknown; height?: unknown };
  return (
    (width !== undefined || height !== undefined) &&
    (width === undefined || isPixels(width)) &&
    (height === undefined || isPixels(height))
  );
}

function readDockRecord(def: DockDefinition, saved: unknown, order: number): DockRecord {
  const obj = saved && typeof saved === "object" ? (saved as Record<string, unknown>) : undefined;
  const size = readSavedSize(obj);
  const floatAt = readFloatAt(obj?.floatAt);
  return {
    open: typeof obj?.open === "boolean" ? obj.open : def.open,
    at: readSavedAt(def, obj),
    ...(size !== undefined ? { size } : {}),
    ...(floatAt ? { floatAt } : {}),
    order,
  };
}

function readStored(
  storage: Pick<StoragePort, "get">,
  defs: readonly DockDefinition[],
): DocksState {
  const raw = parseStoredMap(storage);
  const byId: Record<NodeId, DockRecord> = {};
  let seq = 1;
  for (const def of defs) byId[def.id] = readDockRecord(def, raw[def.id], seq++);
  return { byId, active: {}, seq };
}

function unfloatOthers(
  defs: readonly DockDefinition[],
  byId: Record<NodeId, DockRecord>,
  keepId: NodeId,
): void {
  for (const other of defs) {
    if (other.id === keepId) continue;
    const o = byId[other.id];
    if (o?.open && o.at === "float" && !o.poppedOut) {
      byId[other.id] = { ...o, at: fallbackEdge(other) };
    }
  }
}

function persistState(storage: StoragePort, docks: DocksState): void {
  const out: Record<string, Pick<DockRecord, "open" | "at" | "size" | "floatAt">> = {};
  for (const [id, rec] of Object.entries(docks.byId)) {
    const size =
      rec.size?.width !== undefined || rec.size?.height !== undefined ? rec.size : undefined;
    out[id] = {
      open: rec.open,
      at: rec.at,
      ...(size ? { size } : {}),
      ...(rec.floatAt ? { floatAt: rec.floatAt } : {}),
    };
  }
  try {
    storage.set(STORAGE_KEY, JSON.stringify(out));
  } catch {
    /* storage unavailable or full */
  }
}

function effectivePlaceOf(
  id: NodeId,
  rec: DockRecord,
  resolved: DocksLayout,
): DockPlace | "sheet" | null {
  if (!rec.open) return null;
  if (rec.poppedOut) return "out";
  if (resolved.sheet?.panes.includes(id)) return "sheet";
  if (resolved.floating?.panes.includes(id)) return "float";
  const slot = resolved.slots.find((sl) => sl.panes.includes(id));
  return slot ? slot.edge : rec.at;
}

function dockTitle(env: Env, s: UiState, def: DockDefinition): string {
  return own(s.titles, def.id) ?? def.label ?? env.kinds.title(def.ref);
}

/** Create the Docks engine for a list of declared docks. */
export function createDocksEngine(defs: readonly DockDefinition[]): DocksEngine {
  const byDef = new Map<NodeId, DockDefinition>(defs.map((d) => [d.id, d]));
  const syntheticPanes: PaneNode[] = defs.map((d) => ({
    type: "pane",
    id: d.id,
    ref: d.ref,
    size: { weight: 1 },
  }));
  const paneMap = new Map<NodeId, PaneNode>(syntheticPanes.map((p) => [p.id, p]));

  const docksOf = (s: UiState): DocksState => s.docks ?? readStored({ get: () => null }, defs);
  const dockAreaOf = (s: UiState) => s.pageArea ?? s.area;

  let cachedKey: readonly unknown[] | undefined;
  let cachedLayout: DocksLayout | undefined;

  const resolveFor = (s: UiState, env: Env): DocksLayout => {
    const ds = docksOf(s);
    const da = dockAreaOf(s);
    const key = [ds, da.width, da.height, s.layout, s.view.zoomed, !!s.page, s.dir, s.pageChrome];
    if (cachedKey && cachedLayout && key.every((v, i) => v === cachedKey![i])) return cachedLayout;
    cachedKey = key;
    cachedLayout = resolveDocks(defs, ds, s, env);
    return cachedLayout;
  };

  const publicOf = (
    s: UiState,
    env: Env,
    def: DockDefinition,
    resolved: DocksLayout,
  ): DockState => {
    const rec = docksOf(s).byId[def.id] ?? { open: def.open, at: def.at, order: 0 };
    const area = dockAreaOf(s);
    const size = Object.freeze({
      width: clampAxis(def, "width", rec.size?.width, area, env),
      height: clampAxis(def, "height", rec.size?.height, area, env),
    });
    const place = effectivePlaceOf(def.id, rec, resolved);
    return Object.freeze({
      id: def.id,
      label: dockTitle(env, s, def),
      open: rec.open,
      at: rec.at,
      place,
      size,
      floating: place === "float",
      poppedOut: !!rec.poppedOut,
      places: def.places,
    });
  };

  const viewForDock = (
    x: Snapshot,
    id: NodeId,
    showing: boolean,
    view?: Partial<UiState["view"]>,
  ): UiState["view"] | undefined => {
    const clearZoom =
      showing && !!x.s.view.zoomed && x.s.view.zoomed !== id && paneMap.has(x.s.view.zoomed);
    if (!view && !clearZoom) return undefined;
    return { ...x.s.view, ...(clearZoom ? { zoomed: undefined } : {}), ...view };
  };

  const clearsFullScreen = (
    x: Snapshot,
    id: NodeId,
    showing: boolean,
    view?: UiState["view"],
  ): boolean => {
    const full = x.s.fullScreen;
    if (!full) return false;
    return full === id ? (view ?? x.s.view).zoomed !== id : showing;
  };

  const dockChange = (
    x: Snapshot,
    id: NodeId,
    docks: DocksState,
    opts: { msg?: string; view?: Partial<UiState["view"]>; focus?: NodeId },
  ): Change => {
    const showing = opts.focus === id;
    const view = viewForDock(x, id, showing, opts.view);
    const patch = clearsFullScreen(x, id, showing, view)
      ? { docks, fullScreen: undefined }
      : { docks };
    return {
      op: "dock",
      history: "none",
      ...(view ? { view } : {}),
      patch,
      ...(opts.msg ? { msg: opts.msg } : {}),
      ...(opts.focus ? { focusDom: opts.focus } : {}),
    };
  };

  /** Patch one dock record and return a `"dock"` Change (no layout tree mutation, no URL history). */
  function patchDock(
    x: Snapshot,
    id: NodeId,
    updater: (cur: DockRecord, all: DocksState) => DocksState | null,
    opts: { msg?: string; view?: Partial<UiState["view"]>; focus?: NodeId } = {},
  ): Outcome {
    const curAll = docksOf(x.s);
    const cur = curAll.byId[id];
    if (!cur) return refuse("not-found");
    const nextDocks = updater(cur, curAll);
    return nextDocks ? dockChange(x, id, nextDocks, opts) : null;
  }

  const patchDef = (
    x: Snapshot,
    id: NodeId,
    fn: (def: DockDefinition, cur: DockRecord, all: DocksState) => DocksState | null,
    opts?: (def: DockDefinition) => {
      msg?: string;
      view?: Partial<UiState["view"]>;
      focus?: NodeId;
    },
  ): Outcome => {
    const def = byDef.get(id);
    if (!def) return refuse("not-found");
    return patchDock(x, id, (cur, all) => fn(def, cur, all), opts?.(def));
  };

  const isHiddenOpen = (resolved: DocksLayout, cur: DockRecord, all: DocksState, id: NodeId) => {
    if (cur.at !== "float" && all.active[cur.at] !== id) return true;
    const fl = resolved.floating;
    if (fl?.panes.includes(id) && fl.id !== id) return true;
    const sh = resolved.sheet;
    return !!sh?.panes.includes(id) && sh.id !== id;
  };

  const openStep = (x: Snapshot, id: NodeId): Outcome =>
    patchDef(
      x,
      id,
      (_def, cur, all) => {
        if (cur.open && !cur.poppedOut && !isHiddenOpen(resolveFor(x.s, x.env), cur, all, id)) {
          return null;
        }
        const seq = all.seq + 1;
        const nextRec: DockRecord = { ...cur, open: true, poppedOut: false, order: seq };
        const active = cur.at !== "float" ? { ...all.active, [cur.at]: id } : all.active;
        return { byId: { ...all.byId, [id]: nextRec }, active, seq };
      },
      (def) => ({ msg: `${dockTitle(x.env, x.s, def)} opened`, view: { focused: id }, focus: id }),
    );

  const priorPane = (x: Snapshot, id: NodeId) =>
    x.s.view.focusHistory.find((p) => p !== id && x.m.visible.includes(p)) ??
    x.m.visible[0] ??
    x.m.panes[0]?.id;

  /** Focus off a dock that leaves the page, if it had it: back to the pane the person was in before the dock took focus
   *  (opening a dock sets `focused` only, so the history still starts with it), as closing a layout pane does; else the
   *  first on screen. */
  const focusOff = (x: Snapshot, id: NodeId, docks: DocksState): Partial<UiState["view"]> => {
    const sheet = x.m.docks?.sheet;
    if ((sheet ? sheet.id : x.s.view.focused) !== id) return {};
    const under = sheet ? resolveFor({ ...x.s, docks }, x.env).sheet?.id : undefined;
    return { focused: under ?? priorPane(x, id) };
  };

  /** A dock leaves the page, closed or popped out: focus and maximise move off it. */
  const leave = (x: Snapshot, id: NodeId, docks: DocksState, msg: string): Change => {
    const view = {
      ...focusOff(x, id, docks),
      ...(x.s.view.zoomed === id ? { zoomed: undefined } : {}),
    };
    return dockChange(x, id, docks, {
      msg,
      ...(Object.keys(view).length ? { view } : {}),
      ...(view.focused ? { focus: view.focused } : {}),
    });
  };

  const closeStep = (x: Snapshot, id: NodeId): Outcome => {
    const def = byDef.get(id);
    if (!def) return refuse("not-found");
    if (!docksOf(x.s).byId[id]?.open) return null;
    const all = docksOf(x.s);
    const docks = {
      ...all,
      byId: { ...all.byId, [id]: { ...all.byId[id]!, open: false, poppedOut: false } },
    };
    return leave(x, id, docks, `${dockTitle(x.env, x.s, def)} closed`);
  };

  let generation = 0;
  const popSeq = new Map<NodeId, number>();
  const bumpPop = (store: JaliStore, id: NodeId, closeWin = false): number => {
    const next = ++generation;
    popSeq.set(id, next);
    if (closeWin) {
      const pop = serviceOf(store.env, "popOutWindow");
      if (pop?.pane(store, id) === id) pop.close(store, id);
    }
    return next;
  };

  const poppedOutStep = (x: Snapshot, id: NodeId): Outcome => {
    const def = byDef.get(id);
    if (!def) return refuse("not-found");
    const all = docksOf(x.s);
    const cur = all.byId[id]!;
    if (cur.open && cur.poppedOut) return null;
    const seq = all.seq + 1;
    const docks = {
      ...all,
      byId: { ...all.byId, [id]: { ...cur, open: true, poppedOut: true, order: seq } },
      seq,
    };
    return leave(x, id, docks, `${dockTitle(x.env, x.s, def)} popped out`);
  };

  const edgeExtra = (s: UiState, env: Env, edge: DockEdge): number =>
    s.page && pageChromeOf(s, env).sides[edge] ? env.spacing.inset : 0;

  const fitsEdgeRoom = (
    s: UiState,
    env: Env,
    def: DockDefinition,
    edge: DockEdge,
    room: { width: number; height: number },
  ): boolean => {
    const isSide = edge === "left" || edge === "right";
    const axis = isSide ? room.width : room.height;
    const minSize = dockBounds(def, edge, dockAreaOf(s), env).min;
    if (axis - edgeExtra(s, env, edge) < minSize) return false;
    return !isSide || sideEdgeHeightFits(s, env, minSize);
  };

  const fitsEdge = (s: UiState, env: Env, id: NodeId, edge: DockEdge): boolean => {
    const def = byDef.get(id);
    const r = resolveFor(s, env);
    if (!def || !r.room) return true;
    const rec = docksOf(s).byId[id];
    if (rec?.open && !rec.poppedOut && rec.at === edge) {
      return r.slots.some((sl) => sl.edge === edge && sl.panes.includes(id));
    }
    return fitsEdgeRoom(s, env, def, edge, r.room);
  };

  const moveStep = (x: Snapshot, id: NodeId, place: DockEdge | "float"): Outcome => {
    const def = byDef.get(id);
    if (!def) return refuse("not-found");
    if (!def.places.includes(place)) return refuse("not-allowed");
    const title = dockTitle(x.env, x.s, def);
    const tight = place !== "float" && !fitsEdge(x.s, x.env, id, place);
    return patchDock(
      x,
      id,
      (cur, all) => {
        if (cur.open && !cur.poppedOut && cur.at === place) return null;
        const seq = all.seq + 1;
        const nextById: Record<NodeId, DockRecord> = { ...all.byId };
        // At most one floating dock at a time: floating a second returns the first to its edge (rule 7).
        if (place === "float") unfloatOthers(defs, nextById, id);
        const { floatAt: _dropFloat, ...rest } = cur;
        nextById[id] = {
          ...(place === "float" ? cur : rest),
          open: true,
          at: place,
          poppedOut: false,
          order: seq,
        };
        const active = place !== "float" ? { ...all.active, [place]: id } : all.active;
        return { byId: nextById, active, seq };
      },
      {
        msg:
          place === "float"
            ? `${title} floating`
            : tight
              ? `${title} set to ${place}, floating until there is room`
              : `${title} moved to ${place}`,
        view: {
          focused: id,
          ...(x.s.view.zoomed === id ? { zoomed: undefined } : {}),
        },
        focus: id,
      },
    );
  };

  const moveOut = (store: JaliStore, id: NodeId) => {
    const def = byDef.get(id);
    if (!def) return store.apply(() => refuse("not-found"));
    if (!def.places.includes("out")) return store.apply(() => refuse("not-allowed"));
    const pop = serviceOf(store.env, "popOutWindow");
    if (!pop?.can()) return store.apply(() => refuse("unavailable"));
    const cur = docksOf(store.get()).byId[id];
    if (cur?.open && cur.poppedOut && pop.pane(store, id) === id) return store.apply(() => null);
    const req = bumpPop(store, id);
    void Promise.resolve(pop.open(store, id))
      .then((opened) => {
        if (!opened) return;
        if (popSeq.get(id) !== req) {
          if (pop.pane(store, id) === id) pop.close(store, id);
          return;
        }
        store.apply((x) => poppedOutStep(x, id));
      })
      .catch(() => {});
    return store.apply(() => null);
  };

  const moveTo = (store: JaliStore, id: NodeId, place: DockPlace) => {
    if (place === "out") return moveOut(store, id);
    const res = store.apply((x) => moveStep(x, id, place));
    if (res.ok) bumpPop(store, id, true);
    return res;
  };

  const closeDock = (store: JaliStore, id: NodeId) => {
    const res = store.apply((x) => closeStep(x, id));
    if (res.ok && !docksOf(store.get()).byId[id]?.open) bumpPop(store, id, true);
    return res;
  };

  const toggleDock = (store: JaliStore, id: NodeId) => {
    const cur = docksOf(store.get()).byId[id];
    if (!cur) return store.apply(() => refuse("not-found"));
    return cur.open ? closeDock(store, id) : store.apply((x) => openStep(x, id));
  };

  const resizeStep = (
    x: Snapshot,
    id: NodeId,
    size: { width?: number; height?: number },
  ): Outcome =>
    patchDef(x, id, (def, cur, all) => {
      const area = dockAreaOf(x.s);
      const next = { ...cur.size };
      for (const axis of AXES) {
        const want = size[axis];
        if (want !== undefined) next[axis] = clampAxis(def, axis, want, area, x.env);
      }
      if (next.width === cur.size?.width && next.height === cur.size?.height) return null;
      return { ...all, byId: { ...all.byId, [id]: { ...cur, size: next } } };
    });

  const runForId = (store: JaliStore, id: unknown, fn: (x: Snapshot, valid: NodeId) => Outcome) =>
    typeof id === "string" && id
      ? store.apply((x) => fn(x, id))
      : store.apply(() => refuse("invalid"));

  const api = (store: JaliStore): JaliDocks =>
    Object.freeze<JaliDocks>({
      open: (id) => {
        const res = runForId(store, id, openStep);
        if (res.ok) bumpPop(store, id, true);
        return res;
      },
      close: (id) =>
        typeof id === "string" && id ? closeDock(store, id) : store.apply(() => refuse("invalid")),
      toggle: (id) =>
        typeof id === "string" && id ? toggleDock(store, id) : store.apply(() => refuse("invalid")),
      move: (id, place) =>
        isPlace(place) && typeof id === "string" && id
          ? moveTo(store, id, place)
          : store.apply(() => refuse("invalid")),
      resize: (id, size) =>
        isResize(size)
          ? runForId(store, id, (x, valid) => resizeStep(x, valid, size))
          : store.apply(() => refuse("invalid")),
      get: (id) => {
        const def = byDef.get(id);
        return def
          ? publicOf(store.get(), store.env, def, resolveFor(store.get(), store.env))
          : undefined;
      },
      list: () => {
        const s = store.get();
        const r = resolveFor(s, store.env);
        return defs.map((d) => publicOf(s, store.env, d, r));
      },
    });

  const commands = (env: Env): CommandDef[] => {
    const out: CommandDef[] = [];
    const pop = serviceOf(env, "popOutWindow");
    for (const def of defs) {
      const label = def.label ?? env.kinds.title(def.ref);
      out.push({
        id: `dock.${def.id}.toggle`,
        title: `Toggle ${label}`,
        group: "Layout",
        run: (store) => toggleDock(store, def.id),
      });
      for (const place of def.places) {
        if (place === "out" && !pop?.can()) continue;
        const title =
          place === "float"
            ? `Float ${label}`
            : place === "out"
              ? `Pop out ${label}`
              : `Move ${label} to the ${place}`;
        out.push({
          id: `dock.${def.id}.${place}`,
          title,
          group: "Layout",
          run: (store) => moveTo(store, def.id, place),
        });
      }
    }
    return out;
  };

  const reportedPlace = (rec: DockRecord): DockPlace => (rec.poppedOut ? "out" : rec.at);
  const emit: DocksEngine["emit"] = (prev, next, input, send) => {
    const a = docksOf(prev);
    const b = docksOf(next);
    if (a === b) return;
    for (const def of defs) {
      const p = a.byId[def.id];
      const n = b.byId[def.id];
      if (!p || !n) continue;
      const pPlace = reportedPlace(p);
      const nPlace = reportedPlace(n);
      if (p.open !== n.open || pPlace !== nPlace) {
        if (!n.open) popSeq.delete(def.id);
        send("dock", { id: def.id, open: n.open, at: nPlace, input });
      }
    }
  };

  return {
    definitions: defs,
    api,
    initialState: (storage) => readStored(storage, defs),
    persist: persistState,
    panes: () => syntheticPanes,
    pane: (id) => (id ? paneMap.get(id) : undefined),
    close: (prev, nextDocks) => {
      if (!nextDocks) return [];
      const cur = docksOf(prev);
      const out: { pane: NodeId; ref: PaneNode["ref"] }[] = [];
      for (const def of defs) {
        if (cur.byId[def.id]?.open && !nextDocks.byId[def.id]?.open) {
          out.push({ pane: def.id, ref: def.ref });
        }
      }
      return out;
    },
    open: (s, id) => !!docksOf(s).byId[id]?.open,
    area: (s, env) => {
      const m = resolveFor(s, env).middle;
      return { width: m.width, height: m.height };
    },
    resolve: resolveFor,
    probeSideHeights: (s, env, pageArea, rail, probe, cached, cap) =>
      probeSideDockHeights(defs, docksOf(s), s, env, pageArea, rail, probe, cached, cap),
    paneArea: (prev, next, env) => {
      const box = next.layoutBox;
      if (!box || !next.page || paneBoxUnchanged(prev, next)) return next;
      const resolved = resolveFor(next, env);
      const { width, height } = paneSizeOf(next, box, env, resolved, !boxOnlyChanged(prev, next));
      return width === next.area.width && height === next.area.height
        ? next
        : { ...next, area: { width, height } };
    },
    measured: measuredLayout,
    samePage: (s, pageArea, pageChrome) =>
      !!s.pageArea &&
      s.pageArea.width === pageArea.width &&
      s.pageArea.height === pageArea.height &&
      samePageChrome(s.pageChrome, pageChrome),
    fits: fitsEdge,
    resetSize: (store, id) =>
      store.apply((x) =>
        patchDef(x, id, (_def, cur, all) => {
          // A divider resets the axis it sizes; a floating dock both.
          const axes = cur.at === "float" ? AXES : [axisOf(cur.at)];
          if (axes.every((a) => cur.size?.[a] === undefined)) return null;
          const kept = { ...cur.size };
          for (const a of axes) delete kept[a];
          const size = kept.width === undefined && kept.height === undefined ? undefined : kept;
          return { ...all, byId: { ...all.byId, [id]: { ...cur, size } } };
        }),
      ),
    activate: (store, id) =>
      store.apply((x) => {
        if (!byDef.has(id)) return refuse("not-found");
        return patchDock(
          x,
          id,
          (cur, all) => {
            if (!cur.open || cur.poppedOut) return null;
            const seq = all.seq + 1;
            const active = cur.at !== "float" ? { ...all.active, [cur.at]: id } : all.active;
            return { byId: { ...all.byId, [id]: { ...cur, order: seq } }, active, seq };
          },
          { view: { focused: id }, focus: id },
        );
      }),
    moveFloat: (store, id, xPos, yPos) =>
      store.apply((x) =>
        patchDef(x, id, (def, cur, all) => {
          const box = floatingRect(
            def,
            { ...cur, floatAt: { x: xPos, y: yPos } },
            dockAreaOf(x.s),
            x.env,
            resolveFor(x.s, x.env).floating?.forced ? forcedFloatTop(x.s) : 0,
          );
          if (cur.floatAt?.x === box.x && cur.floatAt?.y === box.y) return null;
          return {
            ...all,
            byId: { ...all.byId, [id]: { ...cur, floatAt: { x: box.x, y: box.y } } },
          };
        }),
      ),
    returnFromPopOut: (store, id) => {
      bumpPop(store, id);
      return store.apply((x) => {
        if (!byDef.has(id)) return null;
        return patchDock(x, id, (cur, all) =>
          cur.poppedOut
            ? { ...all, byId: { ...all.byId, [id]: { ...cur, poppedOut: false } } }
            : null,
        );
      });
    },
    emit,
    commands,
    order: (s, env, layoutVisible) => dockFocusOrder(resolveFor(s, env), layoutVisible),
    cycle: (x, delta): ViewState | null => {
      const list = dockFocusOrder(resolveFor(x.s, x.env), x.m.flatVisible);
      if (!list.length) return null;
      const i = list.indexOf(x.s.view.focused ?? "");
      const next =
        list[(i < 0 ? (delta > 0 ? 0 : list.length - 1) : i + delta + list.length) % list.length]!;
      return core.focus(x.s.view, next, x.ctx);
    },
    dir: (x, dir: Edge): ViewState | null => {
      const resolved = resolveFor(x.s, x.env);
      const boxes = new Map(x.m.flat.panes.filter((b) => !b.hidden).map((b) => [b.id, b.rect]));
      let origin: { x: number; y: number } | undefined;
      if (x.s.page) {
        if (x.s.pageChrome) {
          const p = resolved.paneInset;
          origin = {
            x: x.s.pageChrome.offset.x + (p?.left ?? x.env.spacing.inset),
            y: x.s.pageChrome.offset.y + (p?.top ?? x.env.spacing.inset),
          };
        } else {
          const c = pageChromeOf(x.s, x.env);
          origin = { x: resolved.middle.x + c.width, y: resolved.middle.y + c.height };
        }
      }
      const next = dockFocusDirection(resolved, x.s.view.focused!, dir, boxes, origin);
      return next ? core.focus(x.s.view, next, x.ctx) : null;
    },
    zoom: (x, id) => {
      if (!id || !paneMap.has(id)) return undefined;
      const rec = docksOf(x.s).byId[id];
      if (!rec?.open) return refuse("not-found");
      if (rec.poppedOut) return refuse("not-allowed");
      // On a phone, open docks show as a sheet and places/maximise don't apply (rule 9); still allow restoring.
      if (x.m.onePane && x.s.view.zoomed !== id && x.s.fullScreen !== id)
        return refuse("not-allowed");
      return null;
    },
    // A closed dock may pop out too: moving it out opens it, as moving it to an edge does.
    canPopOut: (_s, id) => {
      const def = byDef.get(id);
      if (!def) return refuse("not-found");
      return def.places.includes("out") ? undefined : refuse("not-allowed");
    },
    anchor: (x, source) =>
      !core.tree.find(x.s.layout.root, source) && paneMap.has(source)
        ? (x.s.view.focusHistory.find((id) => !!core.tree.find(x.s.layout.root, id)) ??
          x.m.visible[0] ??
          x.m.panes[0]?.id ??
          source)
        : source,
  };
}
