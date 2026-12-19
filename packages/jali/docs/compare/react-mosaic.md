# Jali vs React Mosaic

Compare a tiling tree in React with panes that respond to the available space.

Choose **React Mosaic** when you want to describe the tiles as a tree that your React app can own. Choose **Jali** when the layout needs to adapt to each pane’s minimum size as the window changes.

## Who owns the tree?

React Mosaic 7 starts this example with a row of two tile IDs. `renderTile` receives the ID and its path in the tree. To control the tree from React, pass `value` and `onChange` in place of `initialValue`. Store the tree alongside the rest of your app state.

Jali starts with a row of two record references. It manages the layout as people open, move and close records. An editor can report unsaved work and ask before a change discards it. The window can shrink and expand without your app rewriting the tree.

## Two editors side by side

Use React 19 and load the [shared page styles](benchmarks.md#shared-page-styles) in `index.html`. Choose one example for `src/main.jsx`. Run the install command for that example in your project folder.

### React Mosaic

```sh
npm install react-mosaic-component@7.3.0
```

`src/main.jsx`

```jsx
import { createRoot } from "react-dom/client";
import { Mosaic, MosaicWindow } from "react-mosaic-component";
import "react-mosaic-component/react-mosaic-component.css";

createRoot(document.getElementById("root")).render(
  <Mosaic
    initialValue={{ type: "split", direction: "row", children: ["Draft", "Review"] }}
    renderTile={(id, path) => (
      <MosaicWindow path={path} title={id}>
        <textarea aria-label={id} />
      </MosaicWindow>
    )}
  />,
);
```

### Jali

```sh
npm install jali-layout@0.3.1
```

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

## Cost of this example

React Mosaic had the lowest median resize task time in this run. Its range overlapped with React Resizable Panels. The example includes MosaicWindow and its controls.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| react-mosaic-component 7.3.0 | 40.0 | 3.0 | 42.9 | 5.2 | 4.3–8.7 | 53 |

Sizes are above a plain React baseline. Resize time is the median time spent on main-thread tasks during six window changes. We ran each example seven times on one machine. [Check the method and all six libraries](benchmarks.md) or [download the samples](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [React Mosaic documentation](https://nomcopter.github.io/react-mosaic/)
- [Try the two-pane app](../recipes/resizable-panels.md)
