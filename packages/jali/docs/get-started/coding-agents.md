# Using Jali with coding agents

Give your agent a task, point it to the installed API and check the result in a browser.

## Start with the installed version

Check the version of `jali-layout` in your app. With npm, run `npm ls jali-layout` from the app folder. Open `node_modules/jali-layout/docs/README.md` to find the guides for that version. The website can be ahead of the version you have.

**Using 0.3.1?** For React, start with `JaliRoot` from `jali-layout/react`. The compact, Lite, vanilla, docks and floats entries are new in 0.4.0. Check the package’s `exports` and TypeScript declarations before adding an import.

## A task you can copy

```text
Add a ticket list and a detail pane to this React app.
Read the installed jali-layout docs and check the existing app patterns first.
Use a ticket ID in the link. Keep ticket data in the app's cache.
When I select a ticket, update the detail pane in place.
When I keep a ticket open, let me compare it with another one.
Check the layout at desktop and phone widths, then test F6, reload and Back.
Report the files changed, the checks you ran and anything you could not verify.
```

### Check the result

1. Open ticket 101. Select 102. The same detail pane should now show 102.
2. Choose **Following** in that pane’s header to keep ticket 102 open.
3. Open ticket 103. In a wide window, you should see both 102 and 103.
4. Narrow the window, then widen it. Both tickets should return. If you enabled URL history, reload and check again.

## Before you write code

| Task | Read first |
| --- | --- |
| Keep local drafts and warn before closing | [Working example](../guides/tasks.md#try-a-local-draft) |
| Add Jali to a React app | [Quickstart](quickstart.md) |
| Connect a list and a detail pane | [Following a list](../learn/following.md) |
| Save or share a layout | [Features](../reference/features.md) and [URL history](../guides/url-and-routers.md) |
| Check an import, hook or action | [Core](../reference/core.md), [React](../reference/react.md) and [action signatures](../reference/core/types.md) |
| Give a model tools to arrange panes | [Let an agent arrange panes](../guides/your-app.md#let-an-agent-arrange-panes) |

For the standard React setup, import `defaultFeatures` from `jali-layout/features` and pass `features: defaultFeatures()` to `createJali`. If you select features individually, include `urlSync()` for URL history and `palette()` for the command palette.

Inside a pane component, call `openBeside(ref)`. Outside it, call `jali.actions.openBeside(sourcePaneId, ref)`. Check the result. If `ok` is false, report `reason` and respect the app’s permissions.

The following rules apply to panes rendered by `JaliRoot`. For a repeatable workflow, see the [Jali skill](https://github.com/ramiz-rahman/jali/tree/master/skills/jali).

## The rules

### 1. A kind is data plus a component

Define a pane kind with `definePane` and register it in `createJali({ panes, layout })`. Use the kind to make a reference, such as `ticket({ id: 101 })`. This keeps the ID and other params typed.

Set `width.min` to the smallest width at which the content still works. A larger minimum makes the pane fold sooner. Use `width.comfortable` for the preferred width and `width.max` for the upper limit. See [How a layout fits](../learn/fitting.md).

### 2. Declare params, and read them typed

Declare the params on the pane kind. For example, `params: { id: Number }` gives the component a numeric `params.id`. Use `optional(String)` for an optional string and `oneOf("open", "closed")` for a fixed choice.

If you define the component separately, use `PaneProps<typeof ticketParams>` to reuse the same types. Keep secrets and record contents out of params. They can appear in a shared URL.

### 3. Claim your keys, let the rest bubble

Keys reach the pane's content first. Handle the keys your content uses and call `event.preventDefault()` on each one. Jali leaves a claimed key alone. Let every other key bubble, so ⌘K, F6 and Jali's commands keep working inside your pane.

- Never stop propagation of every key in a container. It cuts off ⌘K and F6.
- Letter keys (J, K) must only act while your content has focus.
- Content that needs every key, such as a code editor, marks its element `data-pane-keys="content"`. Jali then takes only F6 and Shift+F6 there, so focus can always leave.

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

### 4. Select before you open

Call `select(ref)` when the selection changes. When opening a row, call `select(ref)` first and then `openBeside(ref)`. This links the detail pane to the [selection](key-concepts.md#selection).

If the list's filter no longer shows the selected item, say so with `select(ref, { inResults: false })`. A following detail keeps the item, with a note.

The usual row keys are J/K or the arrows to select, Space to `peek(ref)`, and ⌥↵ (Alt+Enter) to `openBeside(ref)`.

### 5. Report unsaved work

Call `useUnsaved(dirty && "an unfinished note")` while the pane has edits. Set `dirty` to false after saving. By default, Jali asks before a change would discard those edits. Leaving the page uses the browser’s own prompt.

Moving a pane or folding it into a tab keeps it mounted, so these changes need no prompt.

### 6. Use `usePaneState` for what the person expects back

Use `usePaneState(key, initial)` for a draft, sort order or scroll position. Store only JSON values. Jali drops this state when the pane closes for good or shows another object. Use React state for temporary UI such as an open menu.

`note-editor.tsx`

```tsx
import { useState } from "react";
import { keyHint } from "jali-layout";
import {
  definePane,
  useCommands,
  usePaneState,
  useUnsaved,
  type PaneProps,
} from "jali-layout/react";
import { noteBody, saveNote } from "./data";

const noteParams = { id: Number };

function NoteEditor({ params }: PaneProps<typeof noteParams>) {
  const [saved, setSaved] = useState(() => noteBody(params.id));
  // The draft is pane state: it survives a fold, a tab switch, a tuck and a reload, and goes when the pane closes.
  const [draft, setDraft] = usePaneState("draft", saved);
  const save = () => {
    saveNote(params.id, draft);
    setSaved(draft);
  };
  const dirty = draft !== saved;

  // Work the person would lose: closing the pane, or showing another note in it, asks first.
  useUnsaved(dirty && "an unsaved edit to this note");

  // What this pane adds to ⌘K while it is focused. `keys` is a label: the content handles the key itself.
  useCommands([
    {
      id: "save",
      title: "Save note",
      keys: keyHint("Mod+Enter"),
      disabled: dirty ? false : "Nothing to save",
      run: save,
    },
  ]);

  return (
    <textarea
      aria-label="Note"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault(); // claimed
          save();
        }
      }}
    />
  );
}

export const noteEditor = definePane("note", {
  params: noteParams,
  title: ({ id }) => `Note ${id}`,
  width: { min: 280 },
  Component: NoteEditor,
});
```

### 7. Add commands with `useCommands`

List what the pane can do in ⌘K with `useCommands([...])`, on every render. It updates the palette only when a command's id, title, label or reason changes, runs the latest `run`, and removes the commands on unmount. `keys` on a command is a label only; the content still handles the key itself.

### 8. Pause while hidden

When `paused` is true, stop polling, timers and live subscriptions. A hidden pane stays mounted. Keep its state so it can resume when visible. Components inside it can read `usePaused()`.

`clock.tsx`

```tsx
import { useEffect, useState } from "react";
import { definePane, type PaneProps } from "jali-layout/react";

// A live clock that stops while its pane is out of sight (behind a tab, tucked, folded or covered by a maximised pane).
function Clock({ paused }: PaneProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [paused]);
  return <time>{now.toLocaleTimeString()}</time>;
}

export const clock = definePane("clock", {
  title: "Clock",
  width: { min: 200 },
  height: { min: 120 },
  Component: Clock,
});
```

### 9. Read data through the app's shared cache

A list, a detail pane and a preview can show the same ticket. Read it from the same cache in all three places. Use the ticket ID as part of the cache key so an edit updates every view.

With TanStack Query, pass `enabled: !paused` so hidden panes stop fetching, and leave `subscribed` on, so they still hear what other panes fetch for the same query.

### 10. Style the panes

Set Jali’s `--jali-*` CSS variables to match your app. Style the content inside each pane as you normally would. See [Theming](../guides/theming.md) for the layer order and Tailwind setup.

## A checklist for a review

First, run the app’s type check and tests. Then check the behaviour in a browser.

- Narrow the window until panes fold. Widen it again and check that the same draft is still there.
- Use F6 and Shift+F6 to move focus. Check that typing in an editor still works.
- If the app uses URL history, open a pane, reload, then use Back and Forward. Check the pane and its contents each time.

Review the code against these rules.

- Every kind is defined with `definePane` and listed in `createJali({ panes })`.
- The features the app needs are in `createJali({ features })`, and no others.
- Every `width.min` is the narrowest the content works at.
- Refs are made with the kind (`ticket({ id })`), and params are declared, not cast.
- Refs hold ids, not data.
- Content calls `preventDefault()` on the keys it handles and nothing else.
- Lists call `select` before `openBeside`.
- Editable panes call `useUnsaved`.
- State the person expects back uses `usePaneState`.
- Live work stops while `paused`.
- Data comes from the app's shared cache.
- Jali is themed through `--jali-*` tokens, with the layer line in place.
