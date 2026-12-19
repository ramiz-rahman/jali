# Jali vs Golden Layout

Compare mounting components in a browser container with defining React pane kinds.

Choose **Golden Layout** when an existing browser app needs to host different kinds of components under one docking manager. Choose **Jali** when React owns the views and you want pane state, keyboard navigation and folding together.

## Who mounts and removes an editor?

Golden Layout gives your factory a container. In this React example, each container gets a React root. The factory unmounts that root when the container is destroyed. In an app with charts or plain DOM widgets you could attach those directly instead.

Jali renders both notes under one React root. Each note receives typed parameters from its pane kind. Put shared providers above `JaliRoot` so both panes can read the same cache. Use `usePaneState` for values that belong to just one note.

## Two editors side by side

Use React 19 and load the [shared page styles](benchmarks.md#shared-page-styles) in `index.html`. Choose one example for `src/main.jsx`. Run the install command for that example in your project folder.

### Golden Layout

```sh
npm install golden-layout@2.6.0
```

`src/main.jsx`

```jsx
import { createRoot } from "react-dom/client";
import { GoldenLayout } from "golden-layout";
import "golden-layout/dist/css/goldenlayout-base.css";
import "golden-layout/dist/css/themes/goldenlayout-light-theme.css";

const layout = new GoldenLayout(document.getElementById("root"));
function start() {
  layout.registerComponentFactoryFunction("note", (container, state) => {
    const root = createRoot(container.element);
    root.render(<textarea aria-label={state.name} />);
    container.on("destroy", () => root.unmount());
  });
  layout.loadLayout({
    root: {
      type: "row",
      content: ["Draft", "Review"].map((name) => ({
        type: "component",
        componentType: "note",
        title: name,
        componentState: { name },
      })),
    },
  });
}
if (layout.isInitialised) start();
else layout.on("initialised", start);
window.addEventListener("resize", () => layout.setSize(innerWidth, innerHeight));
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

Golden Layout used fewer bytes and less resize task time here. We included React in both apps so the same baseline applies. A plain JavaScript integration would need its own baseline.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| golden-layout 2.6.0 | 29.5 | 2.2 | 31.6 | 9.1 | 5.6–9.9 | 36 |

Sizes are above a plain React baseline. Resize time is the median time spent on main-thread tasks during six window changes. We ran each example seven times on one machine. [Check the method and all six libraries](benchmarks.md) or [download the samples](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [Golden Layout documentation](https://golden-layout.github.io/golden-layout/)
- [Keep editor state](../recipes/preserve-state.md)
