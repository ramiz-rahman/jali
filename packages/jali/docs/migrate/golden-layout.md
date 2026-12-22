# Migrate from Golden Layout to Jali

Replace per-container React roots and resize callbacks with one workspace and typed pane parameters.

This guide covers Golden Layout 2.6 apps that mount React components inside containers. For a plain JavaScript app, review the [development branch’s framework-free example](../examples/data-studio.md#panes-without-a-framework) before taking on a React migration.

[See the original Golden Layout example](../compare/golden-layout.md#two-editors-side-by-side) or [plan the rollout](../migrate.md).

## Map the moving parts

| Golden Layout | Jali |
| --- | --- |
| `registerComponentFactoryFunction("note", …)` | Define the kind once with `definePane` |
| `componentState.name` | `params.name` in this example |
| A row of `content` items | A `row` of pane references |
| `createRoot(container.element)` per editor | One React root containing `JaliRoot` |
| `container.on("destroy", …)` | Return a cleanup function from the editor’s `useEffect` |
| A window listener calling `layout.setSize` | Give the host a height and let Jali measure it |

## Build the replacement

Mount `JaliRoot` once. Each editor now renders inside that React tree, so it can read the same providers as the rest of your app. The two names are stable in this example. For editable titles, pass a document ID and look up the title and body in your app.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=golden-layout). Resize the preview without resizing your browser. Both editors should follow the size of their container.

Use the [React TypeScript quickstart](../get-started/quickstart.md#run-the-example) with `jali-layout@0.3.1`. Replace `src/main.tsx` and `src/app.css` with these files.

```tsx
import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/base.css";
import "./app.css";

const note = definePane("note", {
  params: { name: String },
  title: ({ name }) => name,
  width: { min: 300 },
  Component: ({ params }) => <textarea aria-label={params.name} />,
});

const jali = createJali({
  panes: [note],
  layout: row(note({ name: "Draft" }), note({ name: "Review" })),
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
```

`src/app.css`

```css
body {
  margin: 0;
}
#root {
  position: relative;
  height: 100vh;
  display: grid;
}
textarea {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
```

## Check the migration

1. Type a different sentence in each editor. In your browser’s developer tools, change `#root` from `height: 100vh` to `height: 50vh`. Both editors should shrink without a window resize.
2. Change the width of `#root` to `390px`. Use the switcher to read each sentence. Remove the width and height overrides to restore the layout.

## Hand over an existing screen

When switching to Jali, remove the old window resize listener and dispose of the Golden Layout instance. Keep the old container’s destroy handler in place during disposal so it can unmount each React root. Mount the replacement only when the old renderer has released its host.

If an editor subscribes to a document, start that subscription in a React effect keyed by document ID. Return a cleanup function that unsubscribes. Test a document change and a close in your app. Check that the previous document stops sending updates and the current one has a single active subscription.

If your editors use native popout windows, test them separately. The two-pane conversion covers the main window only.
