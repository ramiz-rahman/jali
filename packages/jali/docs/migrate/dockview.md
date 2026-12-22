# Migrate from Dockview to Jali

Replace addPanel calls with a starting row and open a related document from an existing pane.

Move the `api.addPanel` calls from `onReady` into the starting layout. Keep actions that happen later in their event handlers. Here Draft and Review open side by side. Clicking a button in Draft opens Comments.

[See the original Dockview example](../compare/dockview.md#two-editors-side-by-side) or [plan the rollout](../migrate.md).

## Map the moving parts

| Dockview | Jali |
| --- | --- |
| The `components.note` renderer | A `definePane("note", …)` component |
| A panel ID used to load a file | A document ref such as `note({ id: "doc-42" })` |
| Two startup calls in `onReady` | One `row(draft, review)` |
| A panel ID used as a placement target | A pane ID such as `"draft-pane"` |
| A button inside the source panel | `openBeside(ref)` from the pane’s props |

## Build the replacement

In the original example, `"Draft"` identifies both the panel and its contents. Here `"draft-pane"` identifies the pane, `"doc-42"` identifies the file and `"Draft"` is the title. Renaming the file can leave both IDs intact.

The button already knows its source pane. A toolbar outside it can use `jali.actions.openBeside("draft-pane", note({ id: "doc-44" }))` to do the same thing.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=dockview). Choose **Open comments** twice in Draft. Jali should open just one Comments pane.

Use the [React TypeScript quickstart](../get-started/quickstart.md#run-the-example) with `jali-layout@0.3.1`. Replace `src/main.tsx` and `src/app.css` with these files.

```tsx
import { createRoot } from "react-dom/client";
import { createJali, pane, row } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/base.css";
import "./app.css";

const titles: Record<string, string> = {
  "doc-42": "Draft",
  "doc-43": "Review",
  "doc-44": "Comments",
};

const note = definePane("note", {
  params: { id: String },
  title: ({ id }) => titles[id] ?? id,
  width: { min: 300 },
  Component: ({ params, openBeside }) => (
    <div>
      {params.id === "doc-42" && (
        <button onClick={() => openBeside(note({ id: "doc-44" }))}>Open comments</button>
      )}
      <textarea aria-label={titles[params.id] ?? params.id} />
    </div>
  ),
});

const jali = createJali({
  panes: [note],
  layout: row(
    pane(note({ id: "doc-42" }), { id: "draft-pane" }),
    note({ id: "doc-43" }),
  ),
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
```

`src/app.css`

```css
body {
  margin: 0;
}
#root {
  position: relative;
  height: 100vh;
  display: grid;
}
textarea {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
```

## Check the migration

1. Open Comments twice. You should find one Comments pane. Make sure the text you typed in Draft remains.
2. Narrow the window. Jali can fold panes into tabs when a new split would make the editor too narrow.
3. To open Comments below Draft, pass `{ edge: "bottom" }` as the second argument to `openBeside`. Try this in a wide, tall window. [Available space](../learn/fitting.md) still determines which panes can stay visible.

If two views of a file must open independently, include a view identifier in the kind’s params and pass it in each ref. Changing a title alone leaves both requests pointing to the same document.

Keep the old Dockview layout JSON until you have checked any floating groups and separate windows. [Plan the storage transition](../migrate.md#move-saved-layouts-safely).
