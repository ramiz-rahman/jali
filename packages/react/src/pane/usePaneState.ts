/**
 * A pane's own state, kept by the instance: it survives the pane being tabbed, folded, tucked or moved, and a reload
 * (saved through the store's storage port). It is dropped when the pane closes for good or shows another object. It
 * belongs to that object, not to the pane id: another object under the same id starts from `initial`. Values must be
 * JSON.
 *
 *   const [sort, setSort] = usePaneState("sort", { column: "id", dir: "asc" });
 *
 * Use it for what a person would expect back: a scroll position, a sort, a draft. Use React state for the rest.
 *
 * `initial` is read once, as with `useState`: a new object each render doesn't change the value, and an update
 * function's `prev` is that first value until something is stored. What comes back from storage was written by an
 * earlier version of the app, or by hand: give `parse` to check it. It gets the stored value and returns the value to
 * use, or `undefined` to start from `initial` (a value it rejects stays stored until the pane writes its own).
 *
 *   const [sort] = usePaneState("sort", { column: "id", dir: "asc" }, { parse: (v) => (isSort(v) ? v : undefined) });
 */
import { objectKey, own } from "@jali/core/adapter";
import type { UiState } from "@jali/core/adapter";
import { useCallback, useContext, useMemo, useRef, useState } from "react";
import { useStore } from "../state/context";
import { useUi } from "../state/select";
import { PaneContext } from "./context";

/** How `usePaneState` reads what was stored. */
export interface PaneStateOptions<T> {
  /** The stored value as `T`, or `undefined` to use `initial` instead. Called with what storage held (any JSON). */
  parse?: (stored: unknown) => T | undefined;
}

/** What pane `id` keeps under `key` for object `of`, or undefined when there is no pane or the state is another
 *  object's (a reused id, an undo). */
const keptFor = (
  s: Pick<UiState, "paneState" | "paneStateOf">,
  id: string | null,
  of: string | null,
  key: string,
): unknown =>
  of !== null && own(s.paneStateOf, id) === of ? own(own(s.paneState, id), key) : undefined;

export function usePaneState<T>(
  key: string,
  initial: T,
  options?: PaneStateOptions<T>,
): [T, (next: T | ((prev: T) => T)) => void] {
  // The peek sheet (and anything outside a pane) has no pane id: its state is local.
  const pane = useContext(PaneContext);
  const id = pane?.id ?? null;
  const store = useStore();
  // The object the pane shows: state kept under its id for another object (a reused id, an undo) isn't its own.
  const ref = pane?.props.node.ref;
  const of = useMemo(() => (ref ? objectKey(store.env.kinds, ref) : null), [store, ref]);
  // The first `initial`, for the read and the write alike (useState's rule).
  const first = useRef(initial).current;
  const parse = useRef(options?.parse);
  parse.current = options?.parse;
  const read = useCallback(
    (raw: unknown): T => {
      if (raw === undefined) return first;
      if (!parse.current) return raw as T;
      try {
        // Only `undefined` means "use initial": a parser may return `null` as a value of its own.
        const parsed = parse.current(raw);
        return parsed === undefined ? first : parsed;
      } catch {
        return first;
      }
    },
    [first],
  );
  const kept = useUi((s) => keptFor(s, id, of, key));
  // In the peek sheet (no pane), state is local and goes when the sheet does.
  const [local, setLocal] = useState(initial);
  // Parsed once per stored value, so a parse that builds a new object doesn't change the value every render.
  const stored = useMemo(() => read(kept), [read, kept]);
  const value = id ? stored : local;
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      if (!id) return setLocal(next);
      const s = store.get();
      const prev = read(keptFor(s, id, of, key));
      // With the object this hook saw: a setter kept after the pane moved to another object writes nothing.
      store.actions.setPaneState(
        id,
        key,
        typeof next === "function" ? (next as (p: T) => T)(prev) : next,
        ref,
      );
    },
    [id, key, store, read, of, ref],
  );
  return [value, set];
}
