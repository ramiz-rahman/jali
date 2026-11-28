/**
 * A day's stops as a list with a cursor (ui/lib/cursor-list.ts): moving selects the stop everywhere (in a peek, only
 * in the peek), Enter shows it, and the cursor's own actions, each a key and a ⌘K command: peek, move to another
 * day, earlier and later, and remove. The cursor is kept in the pane's state, on a stop the day still has.
 */
import { usePaneState, type PaneProps } from "jali-layout/react";
import { useServices } from "../../state/services";
import { idOrNull } from "../../state/saved";
import { mustPlace, type Place } from "../../trip/places";
import type { Day } from "../../trip/plan";
import { useCursorList, type ListAction } from "../../ui/lib/cursor-list";
import { placeRef } from "../../workspace/refs";
import { useMoves } from "../../workspace/use-hub";

/** What the cursor's stop can do, each a key and (with a title) a ⌘K command, said with the stop's name. */
function stopActions(
  cur: Place | null,
  { at, count, n }: { at: number; count: number; n: number },
  run: { peek: () => void; offer: () => void; shift: (by: number) => void; remove: () => void },
): ListAction[] {
  const named = (said: (name: string) => string, unnamed: string) =>
    cur ? said(cur.name) : unnamed;
  const pick = cur ? false : "Pick a stop first";
  return [
    { id: "peek", keys: ["Space"], disabled: pick, run: run.peek },
    {
      id: "move-day",
      title: named((s) => `Move ${s} to another day…`, "Move a stop to another day…"),
      keys: ["M"],
      disabled: pick,
      run: run.offer,
    },
    {
      id: "up",
      title: named((s) => `Move ${s} earlier`, "Move the stop earlier"),
      keys: ["Alt+ArrowUp"],
      disabled: cur && at > 0 ? false : "Nothing to move up",
      run: () => run.shift(-1),
    },
    {
      id: "down",
      title: named((s) => `Move ${s} later`, "Move the stop later"),
      keys: ["Alt+ArrowDown"],
      disabled: cur && at < count - 1 ? false : "Nothing to move down",
      run: () => run.shift(1),
    },
    {
      id: "remove",
      title: named((s) => `Remove ${s} from Day ${n}`, "Remove a stop"),
      keys: ["Delete", "Backspace"],
      disabled: pick,
      run: run.remove,
    },
  ];
}

export function useStopList(
  day: Day,
  { node, select, peek, inPeek }: Pick<PaneProps, "node" | "select" | "peek" | "inPeek">,
) {
  const { changes } = useServices();
  const moves = useMoves();
  const [stored, setCursor] = usePaneState<string | null>("cursor", null, { parse: idOrNull });
  const stops = day.stops;
  const cursor = stored !== null && stops.includes(stored) ? stored : null;
  const at = cursor ? stops.indexOf(cursor) : -1;
  const cur = cursor ? mustPlace(cursor) : null;
  const list = useCursorList({
    items: stops,
    cursor,
    onMove: (id) => {
      setCursor(id);
      if (!inPeek) moves.select(id, { from: node.id });
      else select(placeRef(id));
    },
    onOpen: (id) => moves.select(id, { from: node.id, open: true }),
    // Each action's keys do nothing while it is disabled, so these run only with a stop under the cursor.
    actions: stopActions(
      cur,
      { at, count: stops.length, n: day.n },
      {
        peek: () => peek(placeRef(cur!.id)),
        offer: () => moves.offer(cur!),
        shift: (by) => changes.moveWithinDay(day.n, at, at + by),
        remove: () => changes.removeFromPlan(cur!.id),
      },
    ),
  });
  return { cursor, list };
}
