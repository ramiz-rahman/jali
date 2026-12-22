# Jali vs React Resizable Panels

Compare a draggable split with a layout that keeps editors reachable when they no longer fit side by side.

Choose **React Resizable Panels** for a sidebar and main view that need a draggable divider, or for a docking layout whose model you keep yourself. Choose **Jali** when the open records belong in the address, a detail should follow a list, or the same layout has to work on a phone.

## What should happen when the sidebar gets in the way?

In React Resizable Panels, `Group` contains two `Panel` elements and a `Separator`. Your JSX defines the split. You can give the sidebar a size limit and make it collapsible.

The same package has `Workspace`, a docking layout. People drag tabs between tabsets, split them, float them over the layout and move them from the keyboard. A tabset you mark as collapsible shrinks to its header when it no longer fits. Your app holds the model and saves it.

In Jali, each note asks for at least 300 pixels. The divider also needs space. When both notes fit again, Jali restores the split. Below 600 pixels, the default phone layout shows one pane at a time with a switcher.

**Try the transition.** Change `width.min` in the Jali example to 400. At 700 pixels, choose **1 folded** to reach the other note. At 390 pixels, use the switcher. [Try folding in a live example](../recipes/responsive-panes.md).

## Two editors side by side

In a React 19 project, load the [shared page styles](benchmarks.md#shared-page-styles) from `index.html`. Pick one example, run its install command and replace `src/main.jsx` with the code below.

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

`Group` had the smallest download and the fewest elements of all six examples. For a fixed split, that makes it a good starting point. The test uses Jali 0.3.1 with `JaliRoot`. It excludes `Workspace`, which is a closer match for what `JaliRoot` does and about half its download, and [Jali’s smaller options](../get-started/why-jali.md#what-it-costs), which are new in 0.4.0.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| react-resizable-panels 4.27.5 | 17.7 | 0.0 | 17.7 | 5.9 | 4.9–8.1 | 8 |

Download includes gzipped JavaScript and CSS above a plain React baseline. Resize shows the median main-thread time across seven runs of six window changes. Both editors fit throughout. [See the method and all six libraries](benchmarks.md) or [download the raw results](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [Choose between Lite, Compact and the full root](../get-started/choose.md)
- [Migrate from React Resizable Panels to Jali](../migrate/react-resizable-panels.md)
- [React Resizable Panels API](https://github.com/bvaughn/react-resizable-panels)
- [Set minimum widths](../recipes/responsive-panes.md)
