# Jali vs React Mosaic

Compare a tiling tree controlled by React with a layout that folds panes as space runs out.

**React Mosaic** fits an app where React state determines which tiles appear and where they sit. **Jali** fits an app where people open records as they go and each editor needs a minimum amount of space.

## Who owns the tree?

React Mosaic 7 starts with two tile IDs under a split. `renderTile` receives each ID and its path. To store the tree in your React state, replace `initialValue` with `value` and `onChange`.

Jali starts with `row(note({ id: "Draft" }), note({ id: "Review" }))`. The instance tracks changes as people move or close panes. When space runs out, Jali records temporary folds separately from the original arrangement.

**Try inspecting a resize.** Open the [interactive layout tree](../learn/layout-tree.md), switch to JSON and drag a divider. Then [narrow a layout](../recipes/responsive-panes.md) until a pane folds. Decide which changes you want to save and which should depend on the current window.

## Two editors side by side

In a React 19 project, load the [shared page styles](benchmarks.md#shared-page-styles) from `index.html`. Pick one example, run its install command and replace `src/main.jsx` with the code below.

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

React Mosaic had the lowest median resize task time in this run. Its range overlapped with React Resizable Panels. This example uses `MosaicWindow` and its controls, with `initialValue` supplying the starting tree.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| react-mosaic-component 7.3.0 | 40.0 | 3.0 | 42.9 | 5.2 | 4.3–8.7 | 53 |

Download includes gzipped JavaScript and CSS above a plain React baseline. Resize shows the median main-thread time across seven runs of six window changes. Both editors fit throughout. [See the method and all six libraries](benchmarks.md) or [download the raw results](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [React Mosaic documentation](https://nomcopter.github.io/react-mosaic/)
- [Try the two-pane app](../recipes/resizable-panels.md)
