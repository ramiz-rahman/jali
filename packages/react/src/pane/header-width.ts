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
  measure(): NarrowLevel | null;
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

function flushPool(entries: readonly ResizeObserverEntry[] | undefined, active: SharedPool) {
  let targets: Iterable<ObservedHeader>;
  if (entries && entries.length > 0) {
    const unique = new Set<ObservedHeader>();
    for (const e of entries) {
      const item = active.byEl.get(e.target);
      if (item) unique.add(item);
    }
    targets = unique;
  } else {
    targets = active.all;
  }
  // Phase 1 (read-only): measure all affected headers before any React state write to prevent layout thrashing.
  const updates: [ObservedHeader, NarrowLevel][] = [];
  for (const item of targets) {
    const next = item.measure();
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

function watchEl(active: SharedPool, el: Element, entry: ObservedHeader, on: boolean) {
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
  const cached = (entry?.title as HTMLElement | null) ?? null;
  if (cached && cached.isConnected && !hasTabs) return cached;
  const found = h.querySelector<HTMLElement>(TITLE);
  if (entry && found !== entry.title) {
    if (entry.title && active) watchEl(active, entry.title, entry, false);
    if (found && active) watchEl(active, found, entry, true);
    entry.title = found;
  }
  return found;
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
  const st = useRef<{
    now: NarrowLevel;
    back: number[];
    max: NarrowLevel;
    hasTabs: boolean;
    entry: ObservedHeader | null;
    pool: SharedPool | null;
    mounted: boolean;
  }>({
    now: 0,
    back: [],
    max,
    hasTabs,
    entry: null,
    pool: null,
    mounted: false,
  }).current;
  st.max = max;
  st.hasTabs = hasTabs;

  const measure = useCallback((): NarrowLevel | null => {
    const h = ref.current;
    if (!h) return null;
    let at = Math.min(st.now, st.max) as NarrowLevel;
    st.back.length = at;
    const w = h.clientWidth;
    const t = resolveTitle(h, st.entry, st.pool, st.hasTabs);
    if (at > 0 && w >= st.back[at - 1]!) {
      at = (at - 1) as NarrowLevel;
      st.back.length = at;
    } else if (at < st.max) {
      const need = shortBy(h, t, at, st.hasTabs);
      if (need > 0) {
        st.back[at] = w + need + SLACK;
        at = (at + 1) as NarrowLevel;
      }
    }
    if (at === st.now) return null;
    st.now = at;
    return at;
  }, [ref, st]);

  // Observe via one shared ResizeObserver in layout effect (no forced synchronous layout on initial mount:
  // the browser delivers the initial ResizeObserver callback right after natural layout, before paint).
  useIsomorphicLayoutEffect(() => {
    const h = ref.current;
    const active = h ? getPool() : null;
    if (!h || !active) return;
    const title = h.querySelector<HTMLElement>(TITLE);
    const entry: ObservedHeader = { measure, commit: setLevel, title };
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
    if (!st.mounted) {
      st.mounted = true;
      if (typeof ResizeObserver !== "undefined") return;
    }
    const next = measure();
    if (next !== null) setLevel(next);
  }, [level, max, hasTabs, titleKey, measure, st]);

  return Math.min(level, max) as NarrowLevel;
}
