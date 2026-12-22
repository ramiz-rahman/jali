# Build resizable panels in React

Put two editors side by side, drag the divider and check what happens in a narrow window.

Use a `row` for a horizontal split. Jali puts a draggable divider between the two panes. You only need one pane definition because both editors do the same job.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=split). Try changing the minimum width for both editors.

## Start a React project

Use the JavaScript version of the Vite React starter for this example. If you already have an app, install Jali in it and keep your own entry point.

```sh
npm create vite@latest split-view -- --template react
cd split-view
npm install jali-layout@0.3.1
```

Replace `src/main.jsx` with the code below and add `import "./app.css";` at the top. Create `src/app.css` alongside it.

`src/main.jsx`

```jsx
import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/base.css";

const note = definePane("note", {
  params: { id: String },
  title: ({ id }) => id,
  width: { min: 300 },
  Component: ({ params }) => <textarea aria-label={params.id} />,
});
const jali = createJali({
  panes: [note],
  layout: row(note({ id: "Draft" }), note({ id: "Review" })),
});
createRoot(document.getElementById("root")).render(<JaliRoot jali={jali} />);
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

## Check the split

Run `npm run dev` and open the address Vite prints. Type a sentence in Draft and drag the divider. Both editors should change width. Narrow the window until one editor folds into a tab, then widen it. Your sentence should still be there.

If the editors are blank or too short, inspect the height of `#root`. Jali needs a container with space to fill. In a page with a toolbar, give the layout the remaining height.

## Choose the right amount of UI

For a permanent sidebar and a content area, [compare a simpler splitter](../compare/react-resizable-panels.md). If you want to open files as you work, [add a file list and tabs](editor-layout.md). For a vertical split, replace `row` with `column` in the import and the layout.
