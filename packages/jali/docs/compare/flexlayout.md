# Jali vs FlexLayout

Compare restoring a model of tabsets and borders with reopening a set of records from a link.

**FlexLayout** fits a trading desk where people save a precise arrangement of charts, tabsets and border tools. **Jali** fits a review screen where someone needs to send a colleague the records they have open.

## What do you save?

In FlexLayout, `Model.fromJson()` builds the tree and a factory renders each tab. To restore the desk, save `model.toJson()` after a change and pass the result back to `Model.fromJson()`.

In Jali, `note({ id: "Draft" })` identifies the document to open. Use [`persistLayout()`](../recipes/save-dashboard.md) to remember the arrangement on this device or [`urlSync()`](../guides/url-and-routers.md) to share it. The example below starts with both features off.

**Try a handoff.** Open the saved layout in a narrower window. Check which tab is selected, which records remain reachable and whether the recipient can access them. In either app, your code still loads the content and checks permissions.

## Two editors side by side

In a React 19 project, load the [shared page styles](benchmarks.md#shared-page-styles) from `index.html`. Pick one example, run its install command and replace `src/main.jsx` with the code below.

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

FlexLayout added about half as many bytes. Jali used less main-thread time during resizing. The example builds a model with two single-tab groups and no borders. Neither example saves a layout during the test.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.4.0 | 102.2 | 6.6 | 108.8 | 15.8 | 11.5–24.0 | 57 |
| flexlayout-react 0.11.2 | 49.3 | 3.8 | 53.1 | 18.6 | 15.2–23.1 | 67 |

Download includes gzipped JavaScript and CSS above a plain React baseline. Resize shows the median main-thread time across seven runs of six window changes. Both editors fit throughout. [See the method and all six libraries](benchmarks.md) or [download the raw results](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [Migrate from FlexLayout to Jali](../migrate/flexlayout.md)
- [FlexLayout model and factory](https://github.com/caplin/FlexLayout)
- [Save a dashboard](../recipes/save-dashboard.md)
