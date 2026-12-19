# Data Studio

A database browser where the person builds the layout: tables, records, related records, SQL queries and charts, each in a pane.

[Open Data Studio](https://jali.ramizrahman.com/apps/data-studio/?preset=launch-chain) · [Source](https://github.com/ramiz-rahman/jali/tree/master/examples/data-studio)

## What it shows

Each link opens Data Studio in the state that shows it, so you can try it at once.

- **[Pick a launch, follow its rocket](https://jali.ramizrahman.com/apps/data-studio/?preset=launch-chain)**: Move through the launches with J and K. The launch beside the list follows, and its rocket follows the launch. ([how it works](https://jali.ramizrahman.com/learn/following))
- **[SQL drafts stay with their pane](https://jali.ramizrahman.com/apps/data-studio/?preset=query-chart)**: Edit the SQL. The draft is pane state, an edit that hasn't run is unsaved work, and ⌘K gains Run query and Chart this result. ([how it works](https://jali.ramizrahman.com/guides/unsaved-work-and-pane-state))
- **[Ten panes fold into tabs](https://jali.ramizrahman.com/apps/data-studio/?preset=stress-10)**: Narrow the window. Panes fold into tabs one at a time rather than squeeze, and come back as it widens. ([how it works](https://jali.ramizrahman.com/learn/fitting))

## Its data

Every orbital launch attempt since Sputnik, the satellites they carried, and the rockets, launch sites and organisations behind them: real data from Jonathan McDowell's GCAT (CC BY 4.0), running in the browser (PGlite), with no backend.

## Run it yourself

Run `pnpm data-studio` at the repository's root, then open http://localhost:5300.

## Compact editors

[Open Compact editors](https://jali.ramizrahman.com/apps/data-studio/compact.html) to try a React layout with a pane toolbar. Open editor 3, switch to another editor with the toolbar arrows, then reload. The layout is saved on this device. Draft text lasts until reload.

In development, import `CompactRoot` from `jali-layout/compact` and load `jali-layout/compact.css`. Give its parent a height. Pass the instance as `jali`, name the toolbar with `label`, and pass a child function that returns React content for each pane. Use the pane’s `ref` to choose the content and its `id` for actions. Hidden panes stay mounted. To reset local state when the object changes, give the content a React key based on the object’s identity.

The app supplies controls for actions such as opening and closing panes. Use `JaliRoot` when you need Jali’s menus, dialogs, dividers, drag and drop, docks or pane hooks. See [the example source](https://github.com/ramiz-rahman/jali/blob/master/examples/data-studio/src/compact.tsx).

## Panes without a framework

[Open Field notes](https://jali.ramizrahman.com/apps/data-studio/vanilla.html) to try three editable notes without React. F6 and Shift+F6 move between visible notes. Use the arrow keys on the note toolbar to reveal a folded note. Open another note, copy the address or use Back to restore the previous layout. The address contains the arrangement and note IDs. Draft text stays in memory until reload.

Run the Data Studio server and visit `/vanilla.html`. In development, `mountWorkspace(jali, desk, toolbar, renderPane)` from `jali-layout/vanilla` returns a cleanup function. Give it a positioned desk with a height, a labelled toolbar, and a callback that returns an element for a pane. It uses `jali-layout/adapter` for measurement, folding, keyboard navigation and focus. The renderer implements a pane toolbar and keeps editors mounted across folds. It does not implement drag handles, menus or the full React chrome.

## Panes for coding agents

[Open Review desk](https://jali.ramizrahman.com/apps/data-studio/agents.html) to run three simulated sessions side by side. Choose **Next waiting** or press ⌘K ⌘J (Ctrl+K Ctrl+J) to reveal a waiting session. Ask it to show the diff and the test log, move it right, then copy the address to share the arrangement. Approval only changes the demo's local activity. No model runs and no code changes.

The Data Studio server hosts the example at `/agents.html`. In `src/agents.tsx`, each chat pane reports activity with `useActivity` and the header counts waiting sessions and errors from `useJaliState`. Open **Tool definitions** in a session to inspect the JSON sent to a model.

The example's `src/agent-tools.ts` builds an allowlist from the app's kinds and actions. The parameter schema provides both synchronous Standard Schema validation and a Standard JSON Schema input description. Standard Schema validation on its own cannot produce JSON Schema. Bind the tool's `inputSchema` and `execute` to your SDK. Keep permissions in Jali's `allow` rules and return the entire action result so a caller can handle `invalid`, `not-found` or `not-allowed`. Treat pane parameters as public wherever they appear in links.
