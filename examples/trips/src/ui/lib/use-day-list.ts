/**
 * A list of the trip's days that a day plan and a map follow: the overview's, and the budget's by day. The cursor is
 * on the day Jali has selected, so it starts on the day the list's followers show (`selects`) and moves with them
 * when a layout (a preset, a link, Back) gives them another; it is kept in the pane's state for a peek, which selects
 * nothing. The list is a listbox with its rows as options (`aria-activedescendant`), its keys a cursor list's.
 */
import { useJaliState, usePaneState, type PaneProps } from "jali-layout/react";
import { dayNumber } from "../../trip/bundled-plan";
import { dayNumberOf, dayRef } from "../../workspace/refs";
import { useCursorList } from "./cursor-list";

/** The pane's own props it reads: its node, `select`, whether it is a peek, and whether it has the keyboard. */
export interface DayListOptions extends Pick<PaneProps, "node" | "select" | "inPeek" | "focused"> {
  /** The days' numbers, in order. */
  days: readonly number[];
  /** Enter, or a press on the cursor's day. */
  onOpen: (n: number) => void;
  /** After the cursor moves to day `n`. */
  onMove?: (n: number) => void;
  /** A day's number key goes straight to it. */
  numberKeys?: boolean;
}

export type DayList = ReturnType<typeof useDayList>;

export function useDayList({
  node,
  select,
  inPeek,
  focused,
  days,
  onOpen,
  onMove,
  numberKeys = false,
}: DayListOptions) {
  const [kept, setCursor] = usePaneState<number>("cursor", 1, { parse: dayNumber });
  const selected = useJaliState((s) => dayNumberOf(s.selection[node.id]?.ref));
  const cursor = (!inPeek && selected) || kept;
  const moveTo = (n: number) => {
    setCursor(n);
    select(dayRef(n));
    onMove?.(n);
  };
  const list = useCursorList({
    items: days,
    cursor,
    onMove: moveTo,
    onOpen,
    actions: [
      { id: "open-day", title: `Open Day ${cursor}`, keys: ["Enter"], run: () => onOpen(cursor) },
      ...(numberKeys
        ? days.map((n) => ({ id: `day-${n}`, keys: [String(n)], run: () => moveTo(n) }))
        : []),
    ],
  });
  const idOf = (n: number) => `${node.id}-day-${n}`;
  return {
    cursor,
    commands: list.commands,
    /** On the list's element. */
    listbox: {
      role: "listbox",
      "aria-label": "Days",
      tabIndex: 0,
      "aria-activedescendant": idOf(cursor),
      onKeyDown: list.onKeyDown,
      ...list.listProps,
    },
    /** On day `n`'s row. */
    option: (n: number) => ({
      id: idOf(n),
      role: "option",
      "aria-selected": n === cursor,
      "data-active": (n === cursor && focused) || undefined,
      onClick: () => list.press(n),
    }),
  };
}
