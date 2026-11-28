/**
 * A list's cursor that is Jali's selection on the list: the item whose ref is what Jali has selected for the pane, so
 * the detail that follows the list shows it, and a link, Back or the layout opening moves it. Studio's, Markets',
 * Netrunner's and Data Studio's lists each wrote this.
 */
import { useEffect } from "react";
import { sameRef, type ObjectRef } from "jali-layout";
import { useJaliState, type PaneProps } from "jali-layout/react";

export function useSelectionCursor<T>({
  node,
  select,
  items,
  refOf,
  start,
}: Pick<PaneProps, "node" | "select"> & {
  items: readonly T[];
  /** The object an item is, as the list selects it. */
  refOf(item: T): ObjectRef;
  /**
   * Where a list with none of its items selected starts (its first row, the lesson left off). Omitted, it starts
   * nowhere. A kind that declares `selects` already starts on what its follower shows, as the layout opens.
   */
  start?(): T | undefined;
}): { at: number; current: T | undefined; moveTo(item: T): void } {
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  const at = items.findIndex((item) => sameRef(refOf(item), selected));
  const current = at < 0 ? undefined : items[at];
  const first = current === undefined ? start?.() : undefined;
  const startRef = first === undefined ? undefined : refOf(first);
  // By what it names: a new array of the same items is the same start.
  const startKey = startRef ? JSON.stringify(startRef) : "";
  useEffect(() => {
    if (startRef) select(startRef);
    // The ref is remade each render; its key says when it is another.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startKey, select]);
  return { at, current, moveTo: (item) => select(refOf(item)) };
}
