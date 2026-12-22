# Migrate from FlexLayout to Jali

Replace a model and factory with a row of pane references, then group related editors into tabs.

Trace one path through `Model.fromJson`. A row with two single-tab tabsets becomes `row(draft, review)`. If the second tabset also contains History, use `row(draft, tabs(review, history))`. The factory’s job moves into a [pane kind](../get-started/key-concepts.md#kind).

[See the original FlexLayout example](../compare/flexlayout.md#two-editors-side-by-side) or [plan the rollout](../migrate.md).

## Map the moving parts

| FlexLayout | Jali |
| --- | --- |
| A tab’s `component` and the React factory | A pane kind with a React component |
| A tab’s document key and display name | Params that identify the document and a title function |
| The selected tab in a tabset | `active` set to the chosen pane’s ID |
| A tabset with several tabs | `tabs(...)` |
| A horizontal or vertical split | `row(...)` or `column(...)` according to the visual direction |

## Build the replacement

Suppose the saved tabset contains Review followed by History, and the user left History selected. Resolve that selection to a pane ID before building the group. Here `active: "history-tab"` selects the second tab without changing the order. Omit `active` to show the first tab.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=flexlayout). Widen the preview until both groups fit. Check that History is selected, then switch to Review.

Use the [React TypeScript quickstart](../get-started/quickstart.md#run-the-example) with `jali-layout@0.3.1`. Replace `src/main.tsx` and `src/app.css` with these files.

```tsx
import { createRoot } from "react-dom/client";
import { createJali, pane, row, tabs } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/base.css";
import "./app.css";

const note = definePane("note", {
  params: { id: String },
  title: ({ id }) => id,
  width: { min: 300 },
  Component: ({ params }) => <textarea aria-label={params.id} />,
});

const jali = createJali({
  panes: [note],
  layout: row(
    note({ id: "Draft" }),
    tabs(
      { active: "history-tab" },
      pane(note({ id: "Review" }), { id: "review-tab" }),
      pane(note({ id: "History" }), { id: "history-tab" }),
    ),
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

1. Confirm that History is visible first. Select Review, type a sentence, switch to History and return to Review. The sentence should still be there.
2. Drag the divider. Review and History should resize as a group while Draft keeps its own space.
3. Check a saved layout with nested splits. Use `row` for children you see side by side and `column` for children stacked vertically. If the selected tab no longer exists, omit `active` and check which remaining tab opens.

Keep the original model while you decide how to handle borders and separate windows. The example translates only the central row and its tabsets.

For a file list alongside a tabset with a terminal below it, try the [nested editor layout](../recipes/editor-layout.md).
