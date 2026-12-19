# Jali vs FlexLayout

Compare a React docking model with a layout built from typed records and links.

Choose **FlexLayout** when your app owns a model of rows, tabsets and borders. Choose **Jali** when the important part of the layout is which records are open and how they relate.

## What do you save?

FlexLayout builds its model with `Model.fromJson()`. A factory turns each tab into a React component. Save `model.toJson()` after a change and load it again to restore the arrangement. This works well for a trading desk with named tools in fixed regions.

Jali uses the same pane kind for both notes. Each note gets its identity from a parameter. You can give a colleague a link to a set of records with `urlSync()` or remember the layout locally with `persistLayout()`. Save record contents separately in either app.

## Two editors side by side

Use React 19 and load the [shared page styles](benchmarks.md#shared-page-styles) in `index.html`. Choose one example for `src/main.jsx`. Run the install command for that example in your project folder.

### FlexLayout

```sh
npm install flexlayout-react@0.11.2
```

`src/main.jsx`

```jsx
import { createRoot } from "react-dom/client";
import { Layout, Model } from "flexlayout-react";
import "flexlayout-react/style/light.css";

const model = Model.fromJson({
  global: {},
  borders: [],
  layout: {
    type: "row",
    children: ["Draft", "Review"].map((name) => ({
      type: "tabset",
      children: [{ type: "tab", component: "note", name }],
    })),
  },
});
const factory = (node) => <textarea aria-label={node.getName()} />;
createRoot(document.getElementById("root")).render(<Layout model={model} factory={factory} />);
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

FlexLayout added fewer bytes and had a lower median task time. Its example creates slightly more elements. Element count alone would have predicted the wrong order.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| flexlayout-react 0.11.2 | 49.3 | 3.8 | 53.1 | 13.7 | 10.5–18.6 | 67 |

Sizes are above a plain React baseline. Resize time is the median time spent on main-thread tasks during six window changes. We ran each example seven times on one machine. [Check the method and all six libraries](benchmarks.md) or [download the samples](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [FlexLayout model and factory](https://github.com/caplin/FlexLayout)
- [Save a dashboard](../recipes/save-dashboard.md)
