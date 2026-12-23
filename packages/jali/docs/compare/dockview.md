# Jali vs Dockview

Compare placing panels around an editor with opening related records that adapt to the available space.

**Dockview** is a good fit for an IDE where people arrange tools around named editor groups. **Jali** is a good fit for a support desk where each ticket can lead to a different set of customers, orders and replies.

## Who places the next panel?

Suppose a developer wants a terminal below the active file. In the Dockview example, `referencePanel: "Draft"` anchors Review to Draft. Change `direction` from `"right"` to `"below"` to put Review underneath it.

Jali can also request an edge. Inside a pane, `openBeside(ref, { edge: "bottom" })` asks for space below it. When space runs out, Jali can [fold panes and bring them back](../learn/fitting.md) as the window changes.

**Try keeping a record open.** In the [order demo](https://jali.ramizrahman.com/#follow), select an order, choose **Keep** and select another order. Both stay open for comparison. This is useful when the person reading the records decides which ones belong together.

## Two editors side by side

In a React 19 project, load the [shared page styles](benchmarks.md#shared-page-styles) from `index.html`. Pick one example, run its install command and replace `src/main.jsx` with the code below.

### Dockview

```sh
npm install dockview-react@8.11.1
```

`src/main.jsx`

```jsx
import { createRoot } from "react-dom/client";
import { DockviewReact, themeLight } from "dockview-react";
import "dockview-react/dist/styles/dockview.css";

const components = {
  note: ({ api }) => <textarea aria-label={api.id} />,
};
function onReady({ api }) {
  api.addPanel({ id: "Draft", component: "note" });
  api.addPanel({
    id: "Review",
    component: "note",
    position: { referencePanel: "Draft", direction: "right" },
  });
}
createRoot(document.getElementById("root")).render(
  <DockviewReact components={components} onReady={onReady} theme={themeLight} />,
);
```

### Jali

```sh
npm install jali-layout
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

Dockview and Jali added about the same number of compressed bytes. Jali used slightly more main-thread time during resizing. The test starts with two editors already open. It leaves out opening a third record, dragging a panel between groups and restoring a layout.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.4.0 | 102.2 | 6.6 | 108.8 | 15.8 | 11.5–24.0 | 57 |
| dockview-react 8.11.1 | 99.4 | 10.5 | 109.9 | 13.6 | 11.2–15.3 | 60 |

Download includes gzipped JavaScript and CSS above a plain React baseline. Resize shows the median main-thread time across seven runs of six window changes. Both editors fit throughout. [See the method and all six libraries](benchmarks.md) or [download the raw results](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [Migrate from Dockview to Jali](../migrate/dockview.md)
- [Dockview panel placement](https://dockview.dev/docs/core/panels/add/)
- [Build an editor layout](../recipes/editor-layout.md)
