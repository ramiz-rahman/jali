# Find a task

Open a record, save a layout, protect unsaved edits or fix a blank screen.

New to Jali? [Open two notes side by side](../get-started/quickstart.md). Already have an app? [Install Jali](../get-started/installation.md) or [give a coding agent a task](../get-started/coding-agents.md).

Moving an existing app? [Map your panels, tabs and saved layouts to Jali](../migrate.md).

## Build a working example

Choose **Edit in Playground** in the [quickstart](../get-started/quickstart.md) or any recipe to change the code and preview it in your browser.

- [Resize two React panels](../recipes/resizable-panels.md) or [compare the cost of six libraries](../compare/benchmarks.md).
- [Arrange files, editors and a terminal](../recipes/editor-layout.md).
- [Keep a draft when panes move](../recipes/preserve-state.md).
- [Adapt a split view to a phone](../recipes/responsive-panes.md).
- [Save and share a dashboard](../recipes/save-dashboard.md).

## Arrange panes

- [Start with a row, a column or a set of tabs](layouts.md).
- [Set a minimum size and see what folds on a phone](../learn/fitting.md).
- [Open a record next to a list](../learn/opening-and-linking.md#open-beside).
- [Update the detail pane when the selection changes](../learn/following.md).
- [Keep one record open to compare it with another](../learn/following.md#keeping-a-detail).

## Save a layout or a draft

Choose what should survive a reload. A layout records which panes are open and where they sit. A draft is content inside a pane.

| Goal | Use | Check |
| --- | --- | --- |
| Share the layout with a colleague | [`urlSync()`](url-and-routers.md) | Open the link in a fresh browser profile with access to the same records. |
| Restore the layout on this device | [`persistLayout()`](../reference/features.md#persistlayout) | Reload the same page without a layout in the URL. |
| Keep a draft in one pane | [`usePaneState()`](unsaved-work-and-pane-state.md#keep-the-panes-own-state) | Switch tabs and return to the draft. |
| Ask before discarding edits | [`useUnsaved()`](unsaved-work-and-pane-state.md#report-unsaved-work) | Close the edited pane and cancel. The draft should still be there. |

You can combine both layout features. If a link contains a layout, that layout wins on load. Keep private data out of links. Save shared or permanent edits through your app.

## Try a local draft

This example works with **jali-layout 0.3.1**. In the [Quickstart](../get-started/quickstart.md) app, keep `src/app.css` and replace `src/main.tsx` with this file. Open the app at its base URL.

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

1. Open Note 2. Type a few words in **Draft 2**.
2. Close Note 2. Choose **Keep editing** and check that your words remain.
3. Reload. If the browser asks, confirm the reload. Both notes and the draft should return in the same browser with local storage enabled.

This example treats any non-empty draft as unfinished. Clear the text to close without a warning. It uses local storage and sends nothing to a server. It replaces the Quickstart's default features, so the URL stays unchanged and the command palette is off.

## Fit Jali into your app

- [Connect your router to Back and Forward](url-and-routers.md#with-a-router).
- [Give an editor its own keyboard shortcuts](commands-and-keys.md#content-first).
- [Match your theme](theming.md) or [translate the controls](theming.md#translate-jali).
- [Pause work in hidden panes](pane-kinds.md#pause-hidden-panes).
- [Check focus and screen reader behaviour](../learn/accessibility.md).

## Check a problem

- [Nothing appears on screen](troubleshooting.md#nothing-shows-or-every-pane-is-collapsed).
- [A link opens the wrong layout](url-and-routers.md#turn-it-on).
- [An action fails](troubleshooting.md). Inspect `result.reason` before retrying.
- [A package import fails](../get-started/upgrading.md). Check the installed version first.
- [Write a test for the layout](testing.md).
