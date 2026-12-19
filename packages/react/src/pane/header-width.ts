/**
 * How a narrow pane header gives way before its title does, or before its tabs go behind "+N": Jali's buttons move
 * into ⋯ first, then, for the title only, the app's go.
 */
import { useCallback, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useIsomorphicLayoutEffect } from "../layout-effect";

/** How far a narrow header has given way: 1, Jali's tuck, maximise, full screen and pop out moved into ⋯; 2, the app's controls hidden too. */
export type NarrowLevel = 0 | 1 | 2;

/** The shown title: the pane's own, or the shown tab's in a header that holds tabs. */
const TITLE = '.jali-pane-title h2, [role="tab"][aria-selected="true"] .jali-tab-title';
/** The tabs that scroll, in a header that holds tabs. */
const TABS = ".jali-tabs";
/** "A few characters": the title gives way below this many ems. */
const MIN_EMS = 3;
/** Room to spare before a narrow header takes its buttons back, so a width at the edge doesn't flicker. */
const SLACK = 8;

function fontSize(el: HTMLElement): number {
  const px = parseFloat(getComputedStyle(el).fontSize);
  return px > 0 ? px : 13;
}

/**
 * How much wider the header must be for what it shows to fit at level `at`, or 0 when it fits: the shown title cut
 * short below a few characters (`MIN_EMS`) at any level; at the first, tabs past the strip's edge too, so two short tabs
 * aren't one and "+1" for want of the maximise button's room. The app's controls (the second step) are not traded for
 * tabs: a tab behind "+N" is a click away, as the controls in ⋯ would be.
 */
function shortBy(
  h: HTMLElement,
  title: HTMLElement | null,
  at: NarrowLevel,
  hasTabs: boolean,
): number {
  if (title) {
    const tw = title.clientWidth;
    // Skip getComputedStyle when the title is not truncated.
    if (title.scrollWidth > tw + 1) {
      const min = MIN_EMS * fontSize(title);
      if (tw < min) return min - tw;
    }
  }
  if (at === 0 && hasTabs) {
    const tabs = h.querySelector<HTMLElement>(TABS);
    const over = tabs ? tabs.scrollWidth - tabs.clientWidth : 0;
    if (over > 1) return over;
  }
  return 0;
}

interface ObservedHeader {
  header: HTMLElement;
  measure(observedWidth?: number): NarrowLevel | null;
  commit(level: NarrowLevel): void;
  title: Element | null;
}

interface SharedPool {
  ctor: typeof ResizeObserver;
  ro: ResizeObserver;
  /** Map from observed element (header or its title) to its header entry. */
  byEl: Map<Element, ObservedHeader>;
  /** All active header entries (used when a test mock invokes the callback with no entries). */
  all: Set<ObservedHeader>;
}

let pool: SharedPool | null = null;

function entryWidth(e: ResizeObserverEntry): number | undefined {
  const w =
    e.borderBoxSize?.[0]?.inlineSize ?? e.contentBoxSize?.[0]?.inlineSize ?? e.contentRect?.width;
  return w && w > 0 ? w : undefined;
}

function collectWidths(entries: readonly ResizeObserverEntry[], active: SharedPool) {
  const widths = new Map<ObservedHeader, number | undefined>();
  for (const e of entries) {
    const item = active.byEl.get(e.target);
    if (!item) continue;
    if (e.target === item.header) widths.set(item, entryWidth(e));
    else if (!widths.has(item)) widths.set(item, undefined);
  }
  return widths;
}

function flushPool(entries: readonly ResizeObserverEntry[] | undefined, active: SharedPool) {
  const widths = entries?.length ? collectWidths(entries, active) : null;
  const targets = widths ? widths.keys() : active.all;
  // Phase 1 (read-only): measure all affected headers before any React state write to prevent layout thrashing.
  const updates: [ObservedHeader, NarrowLevel][] = [];
  for (const item of targets) {
    const next = item.measure(widths?.get(item));
    if (next !== null) updates.push([item, next]);
  }
  // Phase 2 (write-only): commit synchronously before paint when any narrow level changed,
  // avoiding a second frame (and second Layerize/Paint pass) on resize.
  if (updates.length > 0) {
    flushSync(() => {
      for (const [item, next] of updates) item.commit(next);
    });
  }
}

function getPool(): SharedPool | null {
  if (typeof ResizeObserver === "undefined") return null;
  if (pool && pool.ctor === ResizeObserver) return pool;
  if (pool) pool.ro.disconnect();
  const created: SharedPool = {
    ctor: ResizeObserver,
    ro: null as unknown as ResizeObserver,
    byEl: new Map(),
    all: new Set(),
  };
  created.ro = new ResizeObserver((entries) => flushPool(entries, created));
  pool = created;
  return created;
}

function watchEl(active: SharedPool, el: Element | null, entry: ObservedHeader, on: boolean) {
  if (!el) return;
  if (on) {
    active.byEl.set(el, entry);
    active.ro.observe(el);
  } else {
    active.byEl.delete(el);
    active.ro.unobserve(el);
  }
}

function resolveTitle(
  h: HTMLElement,
  entry: ObservedHeader | null,
  active: SharedPool | null,
  hasTabs: boolean,
): HTMLElement | null {
  const cached = entry?.title as HTMLElement | null | undefined;
  if (cached?.isConnected && !hasTabs) return cached;
  const found = h.querySelector<HTMLElement>(TITLE);
  if (entry && found !== entry.title) {
    if (active) {
      watchEl(active, entry.title, entry, false);
      watchEl(active, found, entry, true);
    }
    entry.title = found;
  }
  return found;
}

interface NarrowState {
  now: NarrowLevel;
  back: number[];
  max: NarrowLevel;
  hasTabs: boolean;
  fitW: number;
  entry: ObservedHeader | null;
  pool: SharedPool | null;
  mounted: boolean;
}

function narrowStep(st: NarrowState, h: HTMLElement, at: NarrowLevel, w: number): NarrowLevel {
  const t = resolveTitle(h, st.entry, st.pool, st.hasTabs);
  const need = shortBy(h, t, at, st.hasTabs);
  if (need > 0) {
    st.back[at] = w + need + SLACK;
    st.fitW = Infinity;
    return (at + 1) as NarrowLevel;
  }
  if (at === 0 && !st.hasTabs && st.max < 2 && w > 0) st.fitW = Math.min(st.fitW, w);
  return at;
}

function nextLevel(st: NarrowState, h: HTMLElement, observedWidth?: number): NarrowLevel | null {
  let at = Math.min(st.now, st.max) as NarrowLevel;
  st.back.length = at;
  if (observedWidth === undefined) st.fitW = Infinity;
  const w = observedWidth ?? h.clientWidth;
  // If the header itself resized to >= a width where `at === 0` already fit (same title, no tabs, no app tools),
  // it still fits without re-measuring.
  if (observedWidth !== undefined && at === 0 && !st.hasTabs && st.max < 2 && w >= st.fitW)
    return null;
  if (at > 0 && w >= st.back[at - 1]!) {
    at = (at - 1) as NarrowLevel;
    st.back.length = at;
    st.fitW = Infinity;
  } else if (at < st.max) {
    at = narrowStep(st, h, at, w);
  }
  if (at === st.now) return null;
  st.now = at;
  return at;
}

/**
 * The header gives way a step at a time while what it shows doesn't fit (`shortBy`), up to `max`. Each step remembers
 * the header width at which it would fit with the step undone, and the header takes it back past that width.
 * Measured, not a container query: what fits depends on the title, the tabs and the buttons, not on one width.
 */
export function useNarrowHeader(
  ref: RefObject<HTMLElement | null>,
  max: NarrowLevel,
  hasTabs = false,
  titleKey?: string,
): NarrowLevel {
  const [level, setLevel] = useState<NarrowLevel>(0);
  const st = useRef<NarrowState>({
    now: 0,
    back: [],
    max,
    hasTabs,
    fitW: Infinity,
    entry: null,
    pool: null,
    mounted: false,
  }).current;
  st.max = max;
  st.hasTabs = hasTabs;

  const measure = useCallback(
    (observedWidth?: number): NarrowLevel | null =>
      ref.current ? nextLevel(st, ref.current, observedWidth) : null,
    [ref, st],
  );

  // Observe via one shared ResizeObserver in layout effect (no forced synchronous layout on initial mount:
  // the browser delivers the initial ResizeObserver callback right after natural layout, before paint).
  useIsomorphicLayoutEffect(() => {
    const h = ref.current;
    const active = h ? getPool() : null;
    if (!h || !active) return;
    const title = h.querySelector<HTMLElement>(TITLE);
    const entry: ObservedHeader = { header: h, measure, commit: setLevel, title };
    st.entry = entry;
    st.pool = active;
    active.all.add(entry);
    watchEl(active, h, entry, true);
    if (title) watchEl(active, title, entry, true);
    return () => {
      active.all.delete(entry);
      watchEl(active, h, entry, false);
      if (entry.title) watchEl(active, entry.title, entry, false);
      st.entry = null;
      st.pool = null;
    };
  }, [ref, measure, st]);

  // Re-check synchronously when the step (`level`), cap (`max`), tabs mode, or shown title changes after mount
  // (e.g. stepping from actions -> tools in one frame), or on mount when there is no ResizeObserver.
  useIsomorphicLayoutEffect(() => {
    st.fitW = Infinity;
    if (!st.mounted) {
      st.mounted = true;
      if (typeof ResizeObserver !== "undefined") return;
    }
    const next = measure();
    if (next !== null) setLevel(next);
  }, [level, max, hasTabs, titleKey, measure, st]);

  return Math.min(level, max) as NarrowLevel;
}
