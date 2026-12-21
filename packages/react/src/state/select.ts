/**
 * Jali's own selectors over the store: each subscribes to exactly what a component reads, and re-renders only when
 * that changes. The public hooks (hooks.ts) are built on the same one (`useSelected`).
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import type { NodeId } from "@jali/core";
import {
  can,
  type ActionResult,
  type JaliStore,
  type Model,
  type ModelGeometry,
  type StepArgs,
  type StepName,
  type UiState,
  devMessage,
} from "@jali/core/adapter";
import { noopSubscribe, useStore } from "./context";

// Development checks test the literal, so a production build drops them and their messages (dev.ts).
declare const process: { env: { NODE_ENV?: string } };

/** The whole snapshot: a selector that picks everything. */
export const whole = <T>(m: T) => m;

/**
 * Part of the state, re-rendering only when it changes by `isEqual` (`Object.is` unless given). A selector may return
 * a new object or array: give `isEqual` (`shallow`) and it re-renders only when what it picked changed. The same
 * implementation as the public `useJaliState`. Server rendering reads the same snapshot (Next.js, Astro).
 * Pass `active = false` to skip registering a store subscription when the feature is inactive on this instance.
 */
export function useUi<T>(
  select: (s: UiState) => T,
  isEqual?: (a: T, b: T) => boolean,
  active: boolean | "live" = true,
): T {
  const store = useStore();
  const sub =
    active === "live" ? store.subscribe : active ? ensureRev(store).derivedSub : noopSubscribe;
  return useSelected(sub, store.get, select, isEqual);
}

/** `value`, or the one kept from an earlier render while `same` says it is the same: an effect's dependency that changes
 *  only when what matters in it does (a ref by `sameRef`, a record by `shallow`). */
export function useKept<T>(value: T, same: (a: T, b: T) => boolean): T {
  const kept = useRef(value);
  if (!same(kept.current, value)) kept.current = value;
  return kept.current;
}

/** The derived model; a new object only when something it depends on changed. */
export function useModel(): Model {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.model, store.model);
}

/** One value read from the model (a title, whether a pane is tucked): re-renders only when it changes by `isEqual`
 *  (`Object.is` unless given). The same implementation as the public `useJaliModel`. */
export function useModelValue<T>(select: (m: Model) => T, isEqual?: (a: T, b: T) => boolean): T {
  const store = useStore();
  return useSelected(store.subscribe, store.model, select, isEqual);
}

const sameGeometry = (a: Model, b: Model) => a.resolved === b.resolved;

/** The model's geometry, re-rendering only when it changes: a pane's live title makes a new model that shares the
 *  geometry (state/model.ts), and doesn't re-render this. It has no titles to read: a title a part shows is a
 *  `useModelValue` of its own. The model is the subscribed snapshot, never read beside it, so a render never mixes
 *  two. */
export const useGeometry = (): ModelGeometry => useModelValue(whole, sameGeometry);

/**
 * Subscribes to `{ m, area }` for tiled layout rendering. Pure tiled geometry resizes paint directly via `onPaint`
 * without waking React; structural or presentation changes bump React so it renders normally.
 */
export function useDirectGeometry(onPaint: (s: UiState, m: Model) => boolean): {
  m: Model;
  area: UiState["area"];
} {
  const store = useStore();
  const [, bump] = useState(0);
  const s0 = store.get(),
    m0 = store.model(),
    r0 = revOf(store, s0);
  if (r0.pres === null) syncPresentation(store, r0);
  const cur = useRef({ rev: r0.nonGeom, res: m0.resolved, paint: onPaint }).current;
  cur.rev = r0.nonGeom;
  cur.res = m0.resolved;
  cur.paint = onPaint;

  useIsomorphicLayoutEffect(() => {
    const sync = () => {
      const s = store.get(),
        m = store.model();
      if (cur.res === m.resolved) return;
      cur.res = m.resolved;
      const rev = revOf(store, s).nonGeom;
      if (rev === cur.rev && cur.paint(s, m)) return;
      cur.rev = rev;
      bump((n) => n + 1);
    };
    const off = store.subscribe(sync);
    sync();
    return off;
  }, [store, cur]);

  return { m: m0, area: s0.area };
}

/** The two states differ only in `dnd` (and optionally `area` / `layoutBox`). */
function diffOnly(a: UiState, b: UiState, area = false): boolean {
  const ka = Object.keys(a) as (keyof UiState)[];
  return (
    ka.length === Object.keys(b).length &&
    ka.every((k) => k === "dnd" || (area && (k === "area" || k === "layoutBox")) || a[k] === b[k])
  );
}

interface StoreRev {
  s: UiState;
  kindsVersion: number;
  /** Bumps on any change other than `dnd`-only. */
  nonDrag: number;
  /** Bumps on any change other than `dnd`-only or pure geometry (`area`/`layoutBox`) when presentation structure is unchanged. */
  nonGeom: number;
  /** One-pane mode for plain tiles, undefined for complex layouts, null until checked. */
  pres: boolean | undefined | null;
  /** Multiplexed subscriber for `useDerived` / `useCan` so geometry-only resizes wake 0 subscribers. */
  derivedSub: (on: () => void) => () => void;
}

const storeRevs = new WeakMap<JaliStore, StoreRev>();

/**
 * Multiplexes many `useSyncExternalStore` subscribers onto one `store.subscribe` listener per store, waking them only
 * when `shouldNotify()` returns true. Returns a stable subscribe function.
 */
export function multiplexStore(
  store: JaliStore,
  shouldNotify: () => boolean,
): (on: () => void) => () => void {
  const subs = new Set<() => void>();
  let off: (() => void) | null = null;
  return (on) => {
    subs.add(on);
    if (!off) {
      off = store.subscribe(() => {
        if (shouldNotify()) for (const fn of subs) fn();
      });
    }
    return () => {
      subs.delete(on);
      if (subs.size === 0 && off) {
        off();
        off = null;
      }
    };
  };
}

function syncPresentation(store: JaliStore, r: StoreRev): boolean {
  const m = store.model();
  // A folded tab can move to another group while the folded IDs stay the same.
  // React owns the tab strips. Direct painting can only move existing boxes.
  const key =
    !m.stacked && !m.docks && !m.content.scrollers.length && !m.resolved.stacks.length
      ? m.onePane
      : undefined;
  const unchanged = key !== undefined && r.pres === key;
  r.pres = key;
  return unchanged;
}

function advanceRev(store: JaliStore, r: StoreRev, prev: UiState, s: UiState, sameKinds: boolean) {
  if (sameKinds && diffOnly(prev, s)) return;
  r.nonDrag++;
  if (sameKinds && diffOnly(prev, s, true)) {
    if (syncPresentation(store, r)) return;
  } else {
    r.pres = null;
  }
  r.nonGeom++;
}

function ensureRev(store: JaliStore): StoreRev {
  let r = storeRevs.get(store);
  if (r) return r;
  const created: StoreRev = {
    s: store.get(),
    kindsVersion: store.env.kinds.version(),
    nonDrag: 0,
    nonGeom: 0,
    pres: null,
    derivedSub: null as unknown as (on: () => void) => () => void,
  };
  // A render can read the new revision before this listener runs. Compare with the last notification.
  let notified = created.nonGeom;
  created.derivedSub = multiplexStore(store, () => {
    const prevDrag = created.nonDrag;
    revOf(store, store.get());
    if (created.nonGeom !== notified) {
      notified = created.nonGeom;
      return true;
    }
    try {
      // In development, still wake on drag-only commits so `checkDragOnly` (J105) validates selectors.
      return process.env.NODE_ENV !== "production" && created.nonDrag === prevDrag;
    } catch {
      return false;
    }
  });
  storeRevs.set(store, created);
  return created;
}

/**
 * Classifies each store state transition ONCE per commit across all `useDerived` / `useCan` subscribers,
 * so 100+ subscribers check a single integer revision instead of walking `UiState` keys or recomputing
 * per-pane permission checks on drag frames and geometry-only window resizes.
 */
function revOf(store: JaliStore, s: UiState): StoreRev {
  const kv = store.env.kinds.version();
  const r = ensureRev(store);
  if (r.s === s && r.kindsVersion === kv) return r;
  const prev = r.s;
  const sameKinds = r.kindsVersion === kv;
  r.s = s;
  r.kindsVersion = kv;
  advanceRev(store, r, prev, s, sameKinds);
  return r;
}

/** In development, says so when a value worked out again for a drag's pointer alone came out different. */
function checkDragOnly(same: () => boolean) {
  try {
    if (process.env.NODE_ENV !== "production" && !same())
      console.error(
        devMessage(
          "J105",
          "a useDerived value changed when only a drag's pointer moved; its derive must not read `dnd`",
        ),
      );
  } catch {
    /* no `process`: production */
  }
}

/**
 * A value read from the store as it is now, and kept, on purpose, until `deps` change: what a menu offered as it opened,
 * or a dialog's choices when it was asked. It never follows the store; to follow it, use `useUi`, `useModelValue` or
 * `useDerived`.
 */
export function useFrozen<T>(
  read: (store: ReturnType<typeof useStore>) => T,
  deps: readonly unknown[],
): T {
  const store = useStore();
  const held = useRef<{ store: typeof store; deps: readonly unknown[]; value: T } | null>(null);
  if (!held.current || held.current.store !== store || !shallow(held.current.deps, deps))
    held.current = { store, deps, value: read(store) };
  return held.current.value;
}

/**
 * A value worked out from the whole instance (a pane's menu and buttons, the command list) that re-renders only when
 * it changes by `same`. It is worked out again when `deps` change or the state does, except when only a drag's pointer
 * moved or only the workspace geometry (`area`/`layoutBox`) resized without changing layout or presentation mode.
 */
interface DerivedCache<T> {
  s: UiState;
  nonDrag: number;
  nonGeom: number;
  deps: readonly unknown[];
  value: T;
}

function canReuseDerived<T>(
  was: DerivedCache<T> | null,
  s: UiState,
  rev: StoreRev,
  deps: readonly unknown[],
): boolean {
  return !!was && shallow(was.deps, deps) && (was.s === s || was.nonGeom === rev.nonGeom);
}

export function useDerived<T>(
  derive: () => T,
  same: (a: T, b: T) => boolean,
  deps: readonly unknown[],
): T {
  const store = useStore();
  const last = useRef<DerivedCache<T> | null>(null);
  const read = () => {
    const s = store.get();
    const rev = revOf(store, s);
    const was = last.current;
    if (was && canReuseDerived(was, s, rev, deps)) {
      if (was.s !== s && was.nonDrag === rev.nonDrag)
        checkDragOnly(() => same(was.value, derive()));
      return was.value;
    }
    const next = derive();
    if (rev.pres === null && rev.s === store.get()) syncPresentation(store, rev);
    const value = was && same(was.value, next) ? was.value : next;
    last.current = { s, nonDrag: rev.nonDrag, nonGeom: rev.nonGeom, deps, value };
    return value;
  };
  return useSyncExternalStore(ensureRev(store).derivedSub, read, read);
}

const sameAnswer = (a: ActionResult, b: ActionResult) =>
  a.ok === b.ok && a.reason === b.reason && a.message === b.message;

/**
 * Whether step `step` would run now (`can(store, step, ...args)`), for rendering: a button or a handle shown only where
 * it may act, or greyed out saying why. Worked out again as the instance changes, re-rendering only when the answer
 * does, so a part never shows an answer from before a change that didn't render it.
 */
export function useCan<N extends StepName>(step: N, ...args: StepArgs<N>): ActionResult {
  const store = useStore();
  return useDerived(() => can(store, step, ...args), sameAnswer, [store, step, ...args]);
}

/**
 * The entries of `ids` in one of the state's per-pane records (`titles`, `unsaved`, `paneAttributes`, `activity`), as a
 * record of those panes only. Re-renders when one of their entries changes, and for no other pane's. The record keeps
 * its identity until then, so it can be an effect's dependency; read it with `own`.
 */
export function useEntriesOf<T>(
  record: (s: UiState) => Readonly<Record<NodeId, T>>,
  ids: readonly NodeId[],
): Readonly<Record<NodeId, T>> {
  const store = useStore();
  const last = useRef<Record<NodeId, T> | null>(null);
  const read = () => {
    const all = record(store.get());
    const was = last.current;
    const next: Record<NodeId, T> = {};
    let same = !!was;
    let n = 0;
    for (const id of ids) {
      if (!Object.hasOwn(all, id) || Object.hasOwn(next, id)) continue;
      const v = all[id]!;
      next[id] = v;
      n++;
      if (same && !(Object.hasOwn(was!, id) && Object.is(was![id], v))) same = false;
    }
    if (same && Object.keys(was!).length === n) return was!;
    return (last.current = next);
  };
  return useSyncExternalStore(ensureRev(store).derivedSub, read, read);
}

/**
 * A value picked from a snapshot (`get()`), kept while `isEqual` says the new pick is the same: a selector may return
 * a fresh object or array. Within one snapshot the pick is worked out once, so React reads the same value back; a new
 * selector (one that reads a changed prop) is worked out again. The shape of `useSyncExternalStoreWithSelector`.
 */
export function useSelected<S, T>(
  subscribe: (fn: () => void) => () => void,
  get: () => S,
  select: (s: S) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  // The value last committed, which a new selector's pick is compared with.
  const committed = useRef<{ value: T } | null>(null);
  const read = useMemo(() => {
    let memo: { s: S; value: T } | null = null;
    return () => {
      const s = get();
      if (memo && Object.is(memo.s, s)) return memo.value;
      const next = select(s);
      const was = memo ?? committed.current;
      const value = was && isEqual?.(was.value, next) ? was.value : next;
      memo = { s, value };
      return value;
    };
  }, [get, select, isEqual]);
  const value = useSyncExternalStore(subscribe, read, read);
  useEffect(() => {
    committed.current = { value };
  }, [value]);
  return value;
}

/** One level of keys (or items) the same by `Object.is`: the equality for a selector that picks several values. Jali's
 *  own components use it; it is not in `jali-layout/react`, so an app writes its own equality function. */
export function shallow<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a))
    return Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a);
  return (
    ka.length === Object.keys(b).length &&
    ka.every(
      (k) =>
        Object.hasOwn(b, k) &&
        Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    )
  );
}
