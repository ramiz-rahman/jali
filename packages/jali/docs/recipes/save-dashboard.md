# Save and share a React dashboard layout

Restore a dashboard on this device, share pane sizes in a link and check which layout opens first.

Use `persistLayout()` to remember where someone left their dashboard. Add `urlSync()` when a colleague should be able to open the same reports from a link. When a link contains a layout, it takes priority over the saved one.

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=dashboard). Open Refunds beside Orders. Download the project to test the URL and saved layout.

## Build a sales dashboard

Use the [TypeScript Quickstart](../get-started/quickstart.md) with `jali-layout@0.3.1`. Replace these two files. This example shares report names and pane sizes. Your app still needs to load each report and check access to it.

`src/main.tsx`

```tsx
import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { persistLayout } from "jali-layout/persist";
import { urlSync } from "jali-layout/url";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";
import "./app.css";

const report = definePane("report", {
  params: { name: String },
  title: ({ name }) => name,
  Component: ({ params, openBeside }) =>
    params.name === "Refunds" ? (
      <p>Refunds this month</p>
    ) : (
      <button onClick={() => openBeside(report({ name: "Refunds" }))}>
        Compare {params.name} with refunds
      </button>
    ),
});

const jali = createJali({
  id: "sales-dashboard",
  panes: [report],
  layout: row(report({ name: "Orders" }), report({ name: "Revenue" })),
  features: [persistLayout(), urlSync({ sizes: "link" })],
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

## Check what wins on load

1. Open the app in a wide window and copy the link before making changes.
2. Open **Refunds** from Orders and drag a divider. Copy the new address.
3. Paste the new address into a fresh browser profile. All three reports should open. At the same window size, check the divider position.
4. In the original browser, visit the app’s base URL without a query string. Check that the saved layout returns.
5. Open the first link. If it carries the original layout, it should show only Orders and Revenue.

## Decide what a link carries

Remove `sizes: "link"` to let each person keep their own divider positions. Remove `urlSync()` to keep the dashboard local. Give separate dashboards different instance IDs to avoid sharing the same storage keys.

Keep private data and access tokens out of pane params. A link can appear in browser history and logs. For apps that already manage navigation, [connect your router](../guides/url-and-routers.md#with-a-router).
