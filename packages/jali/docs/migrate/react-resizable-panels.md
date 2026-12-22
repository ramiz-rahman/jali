# Migrate from React Resizable Panels to Jali

Convert a horizontal Group with two panels into a row and decide how it should behave when the panels no longer fit.

Keep `Group`, `Panel` and `Separator` if all you need is a draggable divider. This example uses the same two editors as the React Resizable Panels 4.27 comparison and adds a way to reach both when the split runs out of room.

[See the original React Resizable Panels example](../compare/react-resizable-panels.md#two-editors-side-by-side) or [plan the rollout](../migrate.md).

## Map the moving parts

| React Resizable Panels | Jali |
| --- | --- |
| Horizontal `Group` | `row(...)` |
| Vertical `Group` | `column(...)` |
| A `Panel` ID that identifies a slot | An optional pane ID in `pane(ref, { id })` |
| An explicit `Separator` | The divider rendered between adjacent panes |
| A panel size constraint | A minimum content width or height in pixels |

## Build the replacement

Each editor needs 400 pixels. At 700 pixels, Jali keeps one editor visible and groups the other under **1 folded** in the tab strip. Below 600 pixels, the [phone layout](../learn/fitting.md#phones-show-one-pane-at-a-time) shows a switcher at the top.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=react-resizable-panels). Drag the divider between Draft and Review, then narrow the preview until only one editor fits.

Use the [React TypeScript quickstart](../get-started/quickstart.md#run-the-example) with `jali-layout@0.3.1`. Replace `src/main.tsx` and `src/app.css` with these files.

```tsx
import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/base.css";
import "./app.css";

const titles: Record<string, string> = { draft: "Draft", review: "Review" };

const note = definePane("note", {
  params: { id: String },
  title: ({ id }) => titles[id] ?? id,
  width: { min: 400 },
  Component: ({ params }) => <textarea aria-label={titles[params.id] ?? params.id} />,
});

const jali = createJali({
  panes: [note],
  layout: row(note({ id: "draft" }), note({ id: "review" })),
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

1. Start at 1200 pixels and type in both editors. Drag the divider, then narrow the window to 700 pixels. Choose **1 folded** and select the other editor. At 390 pixels, switch between Draft and Review at the top. Widen the window again and check both sentences.
2. Focus the divider and use the arrow keys. Check that your previous separator styles and handlers are no longer attached.
3. Keep saved panel percentages under their original key. [Save subsequent changes](../recipes/save-dashboard.md) under a new instance ID.

## Choose starting sizes

For a sidebar beside an editor, define separate kinds so each has its own minimum width. Import `pane` from `jali-layout` and use `pane(sidebar(), { px: 240 })` to request a fixed width. For a proportional split, use `weight` on each child. Weights of 1 and 3 share available space in that ratio when size constraints allow. [See how Jali distributes space](../learn/fitting.md).

## When the panel list is fixed

[LiteRoot](../get-started/quickstart.md#fixed-panes-with-lite) on the development branch takes a fixed panel map and a starting tree. It supports resizable splits and tabs with fewer controls. The example above works on 0.3.1, which does not include Lite.

If you use the separate `Workspace` API, inventory its tabsets and floating windows before switching. This example covers `Group` only.
