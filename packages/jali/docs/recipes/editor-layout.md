# Build a VS Code-style layout in React

Put files on the left, editor tabs on the right and a terminal below the editors.

Start with the outer split. A row puts the file list beside the editing area. Inside the editing area, a column puts the tabs above the terminal. This keeps the file list at full height when you resize the terminal.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=editor). Change the file list width or move the terminal above the tabs.

## Arrange the tools

Use the [React TypeScript Quickstart](../get-started/quickstart.md) with `jali-layout@0.3.1`. Replace both files below. The text areas stand in for a code editor and the terminal shows sample output.

`src/main.tsx`

```tsx
import { createRoot } from "react-dom/client";
import { createJali, row, column, tabs, pane } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";
import "./app.css";

const file = definePane("file", {
  params: { name: String },
  title: ({ name }) => name,
  width: { min: 320 },
  Component: ({ params }) => <textarea aria-label={params.name} />,
});

const files = definePane("files", {
  title: "Files",
  width: { min: 160 },
  Component: ({ openBeside }) => (
    <button onClick={() => openBeside(file({ name: "styles.css" }))}>Open styles.css</button>
  ),
});

const output = definePane("output", {
  title: "Terminal",
  Component: () => <pre>Build complete</pre>,
});

const jali = createJali({
  panes: [files, file, output],
  layout: row(
    pane(files(), { px: 220 }),
    column(
      tabs(file({ name: "main.tsx" }), file({ name: "app.tsx" })),
      pane(output(), { px: 180 }),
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

## Test the layout

1. Type in **main.tsx**, switch to **app.tsx** and switch back. Your text should remain.
2. Drag the terminal divider up. The file list should keep its height.
3. Click **Open styles.css**. The file list requests another editor beside it. Jali can fold panes to make room.

The file list starts at 220 pixels and the terminal at 180 pixels high. These are starting sizes. The `width.min` values tell Jali how narrow the content can go.

## Connect your own editor

Give each file a stable ID, such as its project-relative path. [Report unsaved edits](preserve-state.md) before letting a close discard content. If your editor handles its own shortcuts, [let it claim those keys](../guides/commands-and-keys.md#content-first) and check that F6 still leaves the editor.

For named groups that users can dock around an editor, [compare Dockview](../compare/dockview.md).
