# Jali vs Golden Layout

Compare hosting an editor in a browser container with rendering multiple editors in one React tree.

**Golden Layout** fits a page that already hosts charts, DOM widgets and editors through container callbacks. **Jali** fits a React app where the editors share providers and need to stay usable as the layout narrows.

## Who mounts and removes an editor?

Golden Layout passes a container to your factory. This example creates a React root in each container and unmounts it when the container is destroyed. A chart that already accepts a DOM element can use the container directly.

Jali renders both editors under one `JaliRoot`. Put a provider above it to share a document cache. Keep local details such as a cursor position in [pane state](../guides/unsaved-work-and-pane-state.md).

**Try resizing the host.** Change the height of `#root` while the browser window stays the same size. The Golden Layout sample calls `setSize` on window resize. Jali measures its host. Check whether your editor or chart also needs its own resize callback.

## Two editors side by side

In a React 19 project, load the [shared page styles](benchmarks.md#shared-page-styles) from `index.html`. Pick one example, run its install command and replace `src/main.jsx` with the code below.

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

Golden Layout added fewer bytes and used less main-thread time during resizing. Both examples include React. If your app mounts plain DOM widgets directly, measure that configuration separately.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| golden-layout 2.6.0 | 29.5 | 2.2 | 31.6 | 9.1 | 5.6–9.9 | 36 |

Download includes gzipped JavaScript and CSS above a plain React baseline. Resize shows the median main-thread time across seven runs of six window changes. Both editors fit throughout. [See the method and all six libraries](benchmarks.md) or [download the raw results](https://jali.ramizrahman.com/layout-benchmark.json).

## Next

- [Migrate from Golden Layout to Jali](../migrate/golden-layout.md)
- [Golden Layout documentation](https://golden-layout.github.io/golden-layout/)
- [Keep editor state](../recipes/preserve-state.md)
