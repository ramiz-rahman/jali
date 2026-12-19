# Data Studio

Browse tables, follow related records and compare query results in panes.

[Open Data Studio](https://jali.ramizrahman.com/apps/data-studio/?preset=launch-chain) · [Source](https://github.com/ramiz-rahman/jali/tree/master/examples/data-studio)

## What it shows

Choose a link to try that task in the app.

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

Run the Data Studio server and visit `/vanilla.html`. In development, `defineWorkspaceElement(tagName?)` from `jali-layout/vanilla` registers `<jali-workspace>` (or a custom tag name) as a Web Component for plain HTML, Vue, Angular, Svelte or Lit apps, and is a safe no-op outside a browser. Set its `jali` and `renderPane` properties, and optionally `toolbar-label` (`toolbarLabel`, defaulting to `"Workspace panes"`). It creates light-DOM `.jali-vanilla-tools` (`data-jali-part="tools"`) and `.jali-vanilla-desk` (`data-jali-part="desk"`) containers and tears down cleanly on disconnect or when `jali` or `renderPane` is cleared. You can also call `mountWorkspace(jali, desk, toolbar, renderPane)` directly when you own the desk and toolbar elements; it returns a cleanup function. Give the desk a positioned height and a callback that returns an element for each pane. Both use `jali-layout/adapter` for measurement, folding, keyboard navigation and focus, keep editors mounted across folds, and omit drag handles, menus and the full React chrome.

## Panes for coding agents

[Open Review desk](https://jali.ramizrahman.com/apps/data-studio/agents.html) to run three simulated sessions side by side. Choose **Next waiting** or press ⌘K ⌘J (Ctrl+K Ctrl+J) to reveal a waiting session. Ask it to show the diff and the test log, move it right, then copy the address to share the arrangement. Approval only changes the demo's local activity. No model runs and no code changes.

The Data Studio server hosts the example at `/agents.html`. In `src/agents.tsx`, each chat pane reports activity with `useActivity` and the header counts waiting sessions and errors from `useJaliState`. Open **Tool definitions** in a session to inspect the JSON sent to a model.

The example's `src/agent-tools.ts` builds an allowlist from the app's kinds and actions. The parameter schema provides both synchronous Standard Schema validation and a Standard JSON Schema input description. Standard Schema validation on its own cannot produce JSON Schema. Bind the tool's `inputSchema` and `execute` to your SDK. Keep permissions in Jali's `allow` rules and return the entire action result so a caller can handle `invalid`, `not-found` or `not-allowed`. Treat pane parameters as public wherever they appear in links.
