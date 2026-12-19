# Jali vs Dockview

Choose between a docking API for an editor and a layout that adapts as people open more records.

Choose **Dockview** when people need to arrange groups of tools around an editor. Choose **Jali** when opening more records should keep the current task visible as the available space changes.

## Who places the next panel?

In a code editor you might want a terminal directly below the active file. Dockview lets you name a reference panel and a direction when you add the terminal. In the example, change `right` to `below` and the second editor moves under the first.

In a support desk, a ticket might open a customer, then an order. Define each record as a Jali pane kind. Call `openBeside(ref)` from the current pane. Jali decides what can stay visible. You can [share the resulting layout](../recipes/save-dashboard.md) without writing placement rules for each link.

## Two editors side by side

Use React 19 and load the [shared page styles](benchmarks.md#shared-page-styles) in `index.html`. Choose one example for `src/main.jsx`. Run the install command for that example in your project folder.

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

Dockview added more bytes here, while its resize run used less main-thread time. The examples include different controls. Try a real editor with your usual number of tabs before choosing.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| dockview-react 8.11.1 | 99.4 | 10.5 | 109.9 | 12.0 | 8.3–12.8 | 60 |

Sizes are above a plain React baseline. Resize time is the median time spent on main-thread tasks during six window changes. We ran each example seven times on one machine. [Check the method and all six libraries](benchmarks.md) or [download the samples](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [Dockview panel placement](https://dockview.dev/docs/core/panels/add/)
- [Build an editor layout](../recipes/editor-layout.md)
