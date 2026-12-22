# Preserve React state when panels move

Decide which values belong in component state, which should survive reload and when to warn before closing.

A draft and an open menu have different lifetimes. If a note folds into a tab, its text should stay. If you reopen the app tomorrow, you probably want the menu closed.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=draft). Type a draft and try closing the pane. Download the project to test persistence across reloads.

## Choose where to keep a value

| Value | Where to keep it | When to clear it |
| --- | --- | --- |
| Menu or hover state | React component state | When the interaction ends |
| Text for a particular note | `usePaneState` | When the user saves or discards it |
| Open notes and their positions | `persistLayout()` | When the user resets the layout |
| A saved note shared across devices | Your app’s storage or server | According to your app’s own rules |

Jali keeps folded panes mounted. If your component resets on a resize, check whether your app changes its React `key` or recreates the Jali instance on each render.

## Keep a draft and guard against closing

In the [Quickstart](../get-started/quickstart.md) app, keep the stylesheet and replace `src/main.tsx`. Each note has its own draft even though both use the key `draft`.

`src/main.tsx`

```tsx
import { createRoot } from "react-dom/client";
import { createJali } from "jali-layout";
import { persistLayout } from "jali-layout/persist";
import { definePane, JaliRoot, usePaneState, useUnsaved } from "jali-layout/react";
import "./app.css";
import "jali-layout/styles.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component({ params, openBeside }) {
    const [draft, setDraft] = usePaneState("draft", "");
    useUnsaved(draft.length > 0 && "an unfinished note");
    const next = params.id + 1;
    return (
      <div className="note">
        <label>
          Draft {params.id}
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <button onClick={() => openBeside(note({ id: next }))}>Open note {next}</button>
      </div>
    );
  },
});

const jali = createJali({
  id: "local-notes",
  panes: [note],
  layout: note({ id: 1 }),
  features: [persistLayout()],
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} className="app" />);
```

## Test three ways to leave a note

- **Fold it.** Open Note 2, type a few words and narrow the window. Return to the note. The text should remain.
- **Move it.** Drag the note by its header to another position. Check the same note again.
- **Close it.** Choose **Keep editing** when Jali asks. Then clear the field and close it again. It should close without asking.

This example treats all non-empty text as unfinished. In a real editor, compare the draft with the last successfully saved version. A failed save should leave the warning active. See [the complete Save command](../guides/unsaved-work-and-pane-state.md).

The default browser storage is local to that browser. Avoid storing sensitive text there. Use your app’s own storage policy for private records.
