/**
 * Jali's own selectors over the store: each subscribes to exactly what a component reads, and re-renders only when
 * that changes. The public hooks (hooks.ts) are built on the same one (`useSelected`).
 */
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { NodeId } from "@jali/core";
import {
  can,
  type ActionResult,
  type Model,
  type ModelGeometry,
  type StepArgs,
  type StepName,
  type UiState,
  devMessage,
} from "@jali/core/adapter";
import { useStore } from "./context";

// Development checks test the literal, so a production build drops them and their messages (dev.ts).
declare const process: { env: { NODE_ENV?: string } };

/** The whole snapshot: a selector that picks everything. */
export const whole = <T>(m: T) => m;

/**
 * Part of the state, re-rendering only when it changes by `isEqual` (`Object.is` unless given). A selector may return
 * a new object or array: give `isEqual` (`shallow`) and it re-renders only when what it picked changed. The same
 * implementation as the public `useJaliState`. Server rendering reads the same snapshot (Next.js, Astro).
 */
export function useUi<T>(select: (s: UiState) => T, isEqual?: (a: T, b: T) => boolean): T {
  const store = useStore();
  return useSelected(store.subscribe, store.get, select, isEqual);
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

/** The two states differ only in a drag's pointer (`dnd`). */
function onlyDrag(a: UiState, b: UiState): boolean {
  const ka = Object.keys(a) as (keyof UiState)[];
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => k === "dnd" || a[k] === b[k]);
}

const sameDeps = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((d, i) => Object.is(d, b[i]));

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
 * A value worked out from the whole instance (a pane's menu and buttons, the command list) that re-renders only when
 * it changes by `same`. It is worked out again when `deps` change or the state does, except when only a drag's pointer
 * moved: a drag writes the state every frame. So `derive` must not read `dnd`; development checks that it doesn't.
 */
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
  // `read` is the caller's, and `deps` say when to read again.
  // oxlint-disable-next-line react/exhaustive-deps
  return useMemo(() => read(store), [store, ...deps]);
}

export function useDerived<T>(
  derive: () => T,
  same: (a: T, b: T) => boolean,
  deps: readonly unknown[],
): T {
  const store = useStore();
  const last = useRef<{ s: UiState; deps: readonly unknown[]; value: T } | null>(null);
  const read = () => {
    const s = store.get();
    const was = last.current;
    if (was && sameDeps(was.deps, deps) && (was.s === s || onlyDrag(was.s, s))) {
      if (was.s !== s) checkDragOnly(() => same(was.value, derive()));
      return was.value;
    }
    const next = derive();
    const value = was && same(was.value, next) ? was.value : next;
    last.current = { s, deps, value };
    return value;
  };
  return useSyncExternalStore(store.subscribe, read, read);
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
  return useSyncExternalStore(store.subscribe, read, read);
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
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a),
    kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(
    (k) =>
      Object.hasOwn(b, k) &&
      Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}
