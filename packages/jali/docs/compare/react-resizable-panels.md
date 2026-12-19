# Jali vs React Resizable Panels

Decide whether two adjustable panels need a splitter, a docking layout or automatic folding.

Choose **React Resizable Panels** for a sidebar and a main view that always exist. Choose **Jali** when people open new views as they work and you want those views to fold into tabs.

## What should happen when the sidebar gets in the way?

With React Resizable Panels, the JSX describes the split. Give panels stable IDs and set their size limits. You can make a sidebar collapsible. The example uses a Group with one Separator. If you need tabsets, evaluate the package’s Workspace API separately.

With Jali, try narrowing the window below the two 300-pixel minimums. One note folds into a tab. Widen the window and the two notes return. The app can also open a third note without adding another panel to its JSX.

## Two editors side by side

Use React 19 and load the [shared page styles](benchmarks.md#shared-page-styles) in `index.html`. Choose one example for `src/main.jsx`. Run the install command for that example in your project folder.

### React Resizable Panels

```sh
npm install react-resizable-panels@4.27.5
```

`src/main.jsx`

```jsx
import { createRoot } from "react-dom/client";
import { Group, Panel, Separator } from "react-resizable-panels";

createRoot(document.getElementById("root")).render(
  <Group orientation="horizontal">
    <Panel id="draft">
      <textarea aria-label="Draft" />
    </Panel>
    <Separator style={{ flexBasis: 4, background: "silver" }} />
    <Panel id="review">
      <textarea aria-label="Review" />
    </Panel>
  </Group>,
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

Group had the smallest bundle and the fewest elements in this test. Those savings matter if the only interaction you need is dragging a divider. These numbers apply to Group alone.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| react-resizable-panels 4.27.5 | 17.7 | 0.0 | 17.7 | 5.9 | 4.9–8.1 | 8 |

Sizes are above a plain React baseline. Resize time is the median time spent on main-thread tasks during six window changes. We ran each example seven times on one machine. [Check the method and all six libraries](benchmarks.md) or [download the samples](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [React Resizable Panels API](https://github.com/bvaughn/react-resizable-panels)
- [Set minimum widths](../recipes/responsive-panes.md)
