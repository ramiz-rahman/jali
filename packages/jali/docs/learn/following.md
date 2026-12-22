# Following a list

Show the selected record beside a list. Keep a record open to compare it with another.

Select a ticket in the list on the left. Its details appear on the right. Move to another ticket and the same pane updates. To make this work, tell Jali which ticket the list has selected.

*Live demo on the site: Select rows in the list with J and K: the detail beside it follows, in place.*

## The list reports its selection

Call `select(ref)` whenever the list cursor moves to a different record, including when someone presses J, K or an arrow key. Call `select(null)` to clear it. The selection identifies one record even if several rows are checked or keyboard focus moves to a different pane.

`ticket-list.tsx`

```tsx
import { useState, type KeyboardEvent } from "react";
import { definePane, type PaneProps } from "jali-layout/react";
import { tickets } from "./data";
import { ticket } from "./ticket";

function TicketList({ node, select, peek, openBeside }: PaneProps) {
  const [index, setIndex] = useState<number | null>(null);
  const current = index === null ? undefined : tickets[index];
  const optionId = (id: number) => `${node.id}-ticket-${id}`; // unique per pane

  // Move the cursor and tell Jali what is selected. A following detail shows it once it rests.
  const selectAt = (i: number) => {
    const next = Math.max(0, Math.min(tickets.length - 1, i));
    setIndex(next);
    select(ticket({ id: tickets[next]!.id }));
  };
  // Select first, then open: the detail that opens is linked to the selection, so it follows the list.
  const openAt = (i: number) => {
    if (i !== index) selectAt(i);
    openBeside(ticket({ id: tickets[i]!.id }));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey) return; // ⌘K and Jali's keys bubble on
    if ((e.key === "j" || e.key === "ArrowDown") && !e.altKey) selectAt((index ?? -1) + 1);
    else if ((e.key === "k" || e.key === "ArrowUp") && !e.altKey) selectAt((index ?? 1) - 1);
    else if (e.key === " " && current) peek(ticket({ id: current.id }));
    else if (e.key === "Enter" && e.altKey && index !== null) openAt(index);
    else return; // not ours: let it bubble
    e.preventDefault(); // claimed: Jali leaves this key alone
  };

  return (
    // One tab stop; the cursor is the active option, which screen readers follow (aria-activedescendant).
    <ul
      role="listbox"
      aria-label="Tickets"
      tabIndex={0}
      aria-activedescendant={current ? optionId(current.id) : undefined}
      onKeyDown={onKeyDown}
    >
      {tickets.map((t, i) => (
        <li
          key={t.id}
          id={optionId(t.id)}
          role="option"
          aria-selected={i === index}
          onClick={() => selectAt(i)}
          onDoubleClick={() => openAt(i)}
        >
          #{t.id} {t.subject}
        </li>
      ))}
    </ul>
  );
}

export const ticketList = definePane("tickets", {
  title: "Tickets",
  width: { min: 320 },
  height: { min: 200 },
  Component: TicketList,
});
```

When someone opens a row, call `select(ref)` before `openBeside`. Jali matches the ref to the current selection so the new pane can follow the list.

## The following detail

A detail opened from the list's selected row **follows** the list. Move the selection, and the detail shows the new row in the same pane, at the same place and size. Nothing else on screen moves.

On a phone, or when the detail is behind a tab, opening a row brings the detail to the front on that row. It still follows the list.

A list has at most one following detail of each kind, and it can have followers of several kinds. The detail's header shows a **Following** toggle, so the person can see that it moves with the list.

*Live demo on the site: The Following toggle in the detail's header. Click it to keep this item: it says Kept.*

Focus stays in the list the whole time, so the person keeps moving with J and K. A following step replaces the address rather than adding to the history, so Back skips the rows they passed through.

## Start with a following detail

A layout can put the detail beside its list from the start. Give the list pane an `id`, then name it in the detail's `linkedTo`, with `follows: true`:

```ts filename="src/layouts.ts"
import { pane, row } from "jali-layout";
import { ticket } from "./panes/ticket";
import { ticketList } from "./panes/ticket-list";

export const triage = row(
  pane(ticketList({ queue: "open" }), { id: "list" }),
  pane(ticket({ id: 101 }), { id: "detail", linkedTo: "list", follows: true }),
);
```

`linkedTo` alone makes a plain link: the pane folds behind the list and the list's next link replaces it, but it doesn't follow the selection. A `linkedTo` that names no pane in the layout is reported in the console in development ([J015](../guides/troubleshooting.md#j015)).

## Followers of other kinds

One list can drive details of several kinds. A watchlist selects a quote, and beside it a chart, an order book and the news follow the same instrument. A follower of the selected object's kind shows that object. A follower of another kind shows what its kind says it shows for it, with `follow`:

```tsx filename="src/panes/chart.tsx"
import { definePane } from "jali-layout/react";
import { Chart } from "./chart-view";

export const chart = definePane("chart", {
  params: { symbol: String },
  title: ({ symbol }) => `${symbol} chart`,
  // The watchlist selects quote({ symbol }): show the chart of the same symbol.
  follow: (selected) => ({ symbol: selected.params.symbol }),
  Component: Chart,
});
```

When the selection moves, every follower of the list that can show it moves, together, as one change: one entry replaced in the history, and one announcement. A follower keeps what it shows when its kind has no `follow`, when `follow` returns `undefined`, or when its kind can't read what `follow` gives (a required param missing). A kept detail never moves.

A follower that is keeping what it shows that way says so: its toggle reads **Holding** instead of **Following**, with a dashed outline (`data-follow="idle"`), and its tooltip names what the list selected that it can't show. It moves again with the next selection it can show.

A follower in a group of tabs has the toggle too, after the tabs, for the tab on show. There, following is the icon alone, so the tabs keep their room, and Holding and Kept keep their word.

Opening a chart for the selected quote counts as opening the selection, so the new chart follows the list, or opens kept beside the list's following chart, just as a second quote would.

## Chains: list, list, detail

A list can follow another list. Library, then transcript, then segment detail: the transcript is a follower of the library, and the detail is a follower of the transcript. When the library moves on, the transcript shows the new session. The detail follows only when the transcript, now showing something else, reports its new selection with `select`. So each list in a chain must report its new selection when its own object changes, in an effect on its params, including `select(null)` if it has no row selected. A list that doesn't leaves the detail on the old row.

## It waits for the selection to rest

The detail changes once the selection has rested for 150ms. Holding J to run down the list moves the cursor through every row but loads only the one it stops on. A screen reader hears one "Showing Ticket 104", not one per row.

A list's first selection doesn't wait: no key is repeating yet. Down a chain, that is what keeps it quick. A follower that moves to another object drops the selection it had made in the last one, so the first selection it reports for its new object follows at once: the chain waits for the person's selection to rest once, not once a step.

Opening a row (⌥↵, or a row's open button) while that wait is running shows the row in the detail at once.

## Keeping a detail

"Keep" is what other tools call pinning a follower; in Jali, "pin" is for tabs.

To keep a ticket on screen and go on browsing, the person keeps the detail: click **Following** in its header (it turns to **Kept**), or open the row the detail already shows on screen.

A kept detail stays on its object. The next row opened from the list makes a new following detail beside it, so comparing two tickets is "keep this one, go on".

Clicking **Kept** makes it follow again, and it catches up with the list's selection at once. If another detail was following that list, that one is kept in its place, so there is still only one follower.

## Space shows the row in the detail

With a following detail on screen, Space on a row shows that row in the detail, at once, instead of opening a [peek](../get-started/key-concepts.md#peek). The peek sheet would answer the same question a second time, on top of the answer.

With no following detail, or one that is out of sight (folded, behind a tab, tucked), Space opens the peek sheet as usual.

## Where a list starts

A list with no selection yet, beside a follower that already shows something, would otherwise start on its first row and move the follower straight away. Say what the list selects with `selects`, and it starts on what its follower of that kind shows instead:

```tsx
import { definePane } from "jali-layout/react";
import { Watchlist } from "./watchlist-view";

const watchlist = definePane("watchlist", {
  title: "Watchlist",
  // It reports select(quote({ symbol })): with no selection, it starts on what its following quote shows.
  selects: "quote",
  Component: Watchlist,
});
```

This happens when the instance starts, when a link arrives, and after a preset or `setLayout`, in the same change: nothing moves and there is no step to undo. Only a follower of the kind the list selects counts. A follower of another kind, such as a chart beside a watchlist of quotes, shows what its `follow` gives for a selection. That can't be turned back into the selection, so the list starts on nothing. In a chain, the first list starts first, so a list that follows it starts from the layout as the first one leaves it. A list that already has a selection agrees with its followers instead ([A new layout beside a list](#a-new-layout-beside-a-list)).

Read the selection back to put the cursor there, `useJaliState((s) => s.selection[node.id])`, and report a selection of your own only when there is none (no follower of that kind).

## A new layout beside a list

A list keeps its selection through a preset or `setLayout` when it is in the new layout too (the same `id`). The new layout may put a follower beside it that shows something else. The list and its followers agree as soon as the layout changes, in the same change, and the layout's word wins:

- When the layout gives the list a follower of the selected item's kind, the list's selection becomes what that follower shows. The list's other followers show what their kinds give for it.
- When it gives none of that kind, the list's followers follow its selection, as they would when the selection moves.

A layout that arrives from outside (Back, Forward, a link, a reload) agrees too, on the list's side only. When it gives the list a follower of the selected item's kind that shows something else, the selection becomes what the follower shows. Its followers stay exactly as the link has them, and nothing is announced.

A list that keeps its cursor only in its own state won't see this. To move the cursor with it, read the selection back from Jali, `useJaliState((s) => s.selection[node.id])`, and put the cursor on that item. A kept detail keeps the object the layout gives it. A follower with unsaved work does too: if the layout shows another object in it, the person is asked first, as for any change that would lose the work.

## Not in the current results

If the person filters the list and the followed row is no longer in it, the detail keeps showing it, with a note: "Not in the current results of Tickets". The detail doesn't go blank under them because of a filter. A follower of another kind gets the note too, when what it shows is its view of that row: the chart of a quote the filter removed.

The list says so with `select(ref, { inResults: false })`. Only say it when you know: when the whole result is loaded and the row is not in it. If the row could be further down, past what is loaded, report nothing.

A list should keep its selection on the same item, not the same position, when it is sorted or filtered.

## Unsaved work in the detail

If the following detail has [unsaved work](../get-started/key-concepts.md#unsaved-work), it stays on its object while the list moves on, and Jali says why: "The detail stays put: it has an unsaved reply". Asking on every row would be worse than a detail that waits.

Only the detail with unsaved work is held. When a list has several followers, the others move as usual, in the same change. The announcement is about the one that stayed.

Once its work is saved or discarded (the pane reports no unsaved work), the held detail catches up with the list's selection at once. It is still following throughout: nothing is kept, and the header still says **Following**.

## Links that are not the selection

A link that is not the list's selected row, such as a customer name in a ticket, opens a plain linked pane. It never replaces the following detail or a kept one.

Closing the list unlinks its detail: the detail stays, showing what it showed, and stops following. Undo brings the list back with the link.
