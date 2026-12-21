# Changelog

What changed in each release of `jali-layout`. A change that needs code changed in an app is also in [docs/MIGRATION.md](docs/MIGRATION.md), with the steps.

A pull request that changes something people will notice adds a line under **Unreleased**. A release turns that section into `## <version> · <date>`, and its text becomes the GitHub Release's notes.

## Unreleased

### New

- **API overview and tiering** (`/reference/overview`): groups exports into the first ten names to learn first, common additions, and advanced/adapter sections marked across the core and React references (#204).
- **On-demand layout benchmarks in CI** (`.github/workflows/compare.yml`): runs `tooling/compare/measure.mjs` across all six libraries (Jali, Dockview, FlexLayout, Golden Layout, React Mosaic and React Resizable Panels) on `workflow_dispatch` and on pull requests touching `tooling/compare`, writes a Markdown summary table to the job summary, and uploads `results.json` as the `compare-results` artifact (#204).

- `defineWorkspaceElement()` (`jali-layout/vanilla`) registers `<jali-workspace>` as an SSR-safe Web Component over `mountWorkspace`, with `jali`, `renderPane` and `toolbar-label` / `toolbarLabel` for plain HTML, Vue, Angular, Svelte and Lit apps (#204).
- **Shadow DOM support (#204)**: `<JaliRoot>`, Jali Lite, keyboard shortcuts (`scope: "page"` and `scope: "local"`), focus management, modals, context menus, `aria-labelledby`, and `:host` theme tokens work inside open shadow roots.

- `floats()` adds movable and resizable layout panes with keyboard controls, phone sheets and shareable positions (#143).

- `jali-layout/vanilla` renders a workspace and a keyboard-accessible pane toolbar without React. Try Field notes in the examples (#146).

- Jump to waiting panes and errors with ⌘K ⌘J or `jali.actions.focusNext({ activity: "needs-you" })` (#147).

- `CompactRoot` renders a persistent React workspace with a pane toolbar and app-supplied controls (#145).

- `popOut()` opens several panes independently and supports ordinary browser windows on Firefox and Safari (#144).

- **Jali Lite** adds `jali-layout/lite` and `jali-layout/lite.css` for fixed panes with resizable splits, adaptive tabs, keyboard controls and optional local layout preferences (#145).
- **Docks (`jali-layout/docks`, `jali-layout/docks.css`, #100)**: app-lifetime panes that live at the workspace's edges (`left`, `right`, `top`, `bottom`), float over the layout (`float`), or pop out into their own window (`out` with `popOut()`), outside the layout tree. Docks also fit around curated pages and remember width and height separately. Includes `docks()` / `dock()`, `jali.docks` (`open`, `close`, `toggle`, `move`, `resize`, `get`, `list`), `jali.on("dock", ...)`, APG window splitters, shared-edge tabs, phone sheets, personal storage, ⌘K commands, and the "work wins" fit order (docks shrink then float before layout panes fold).
- `createJali({ inset })`: configure the workspace's outer inset (`--jali-inset`) independently of `gap` (defaults to `gap`), allowing flush app frames (`inset: 0`).
- **The way back from a maximised pane stands out**: a header button that is on (Restore while maximised, Exit full screen, Bring back) always shows, in the accent on its tint (`--jali-accent-mid`), and in `Highlight` under forced colours. The Maximise / Restore button of a pane and of a dock is now a toggle button (`aria-pressed`).
- **Motion tokens `--jali-ease` and `--jali-duration`** (a strong ease-out, 160ms): a maximised pane grows out of the tile it was (its clip opens, so its content is laid out once) while the panes it covers stay in sight; a pane opened beside, split, undone or put back scales in from 97% and fades in where it lands; a drop's zone and its label glide from one place to the next; the peek uses the tokens too. Reshapes slide in 160ms rather than 180ms. Under `prefers-reduced-motion: reduce` nothing moves (the peek only fades). `--jali-duration: 0s` stills it all.

### Fixes

- Further improved splitter-drag, header, and heavy-pane resize performance for large workspaces: plain untucked divider drags now preview only the two adjacent subtrees per frame and build the resized layout tree once on release (cutting inner divider drag JS time in half and outer drag JS time by ~23% on 64-pane grids), `useNarrowHeader` is isolated inside `PaneHeader` so narrow-header transitions never re-render pane frames or content, hover-only pane grip SVGs mount lazily on first pointer entry (-128 idle DOM nodes on 64-pane grids), and `holdWhileResizing` panes now freeze content across container/window resizes as well as divider drags.
- Reduced window-resize and splitter-drag work for large tiled workspaces (such as 64 visible panes): pure tiled geometry updates paint directly onto pane, layout, and divider DOM elements without triggering React re-renders; non-geometry store subscriptions are multiplexed; divider drags use path-only tree updates, diffed inline style writes, and single-lookup canvas slots; layout math and pane-cap checks avoid per-frame allocations; and CSS containment plus non-transform centering on pane grips and divider hairlines eliminate unnecessary Blink paint/transform property nodes (#221).
- Pane header actions are now a single Tab stop (`role="toolbar"` with roving `tabIndex` and arrow/Home/End navigation), cutting keyboard Tab stops across multi-pane workspaces (#204).
- App-provided initial layouts (`createJali({ layout })`) and `LiteRoot` now keep all of their initial panes visible under the default `paneCap` of 8 unless an explicit `paneCap` is passed or saved, and `actions.changeSettings({ paneCap })` applies immediately over any initial or preset pane floor (#204).
- Fixed stale React hook dependency closures across `packages/react` (`Menu` lift positioning, `ListDialog` dynamic `matches`/`rank`, `Scroller` RTL direction flips) and eliminated all 22 `exhaustive-deps` lint disables (#204).
- Avoid Chromium `ResizeObserver loop completed with undelivered notifications` window error events during window, container, and narrow-header resizes by removing `flushSync` inside `ResizeObserver` callbacks and deferring observer-triggered workspace measures to `requestAnimationFrame` (#213).
- Showing a tucked pane from the shelf restores a maximised dock to its edge and keeps the other panes visible (#197).
- Opening or replacing a layout respects the active tab, and F6 can leave a maximised pane. Back and Forward work after startup and paired router writes.
- Docks restore focus and pop-out content when closed. A size change keeps full screen active. Phone sheets keep keyboard focus inside, and dock measurements wait for hydration.
- Keyboard activation still works after dragging a page tab. Double-clicking a tab leaves the pane size alone. Shelf controls and primary buttons show keyboard focus, and toast announcements use persistent live regions.

- Large workspaces do less work when folding and resizing panes. Background tabs keep their content mounted and build header actions when revealed.
- The focused pane stays visible after closing a background tab, tucking or moving a pane, or restoring a workspace from zero height.

- The three-pane example with `persistLayout()` now ships 90.6 KiB of gzipped library JavaScript, down from 91.5 KiB. The package build compresses core and React without changing imports or adding runtime dependencies (#145).

- Apps without `urlSync()` and `chooser()` skip their action implementations, saving another 0.4 KiB of gzipped JavaScript (#145). Custom adapters calling `arrive` or `openMergeChooser` directly need the corresponding feature. See [Migration](docs/MIGRATION.md).

- Smaller pane headers and a lighter command check save about 0.3 KiB of gzipped JavaScript in an app without the tab chooser (#145).

- Large workspaces open and resize faster. Pane headers reuse layout measurements and flat rows of equal minimum widths skip redundant fold searches (#127).

- Large workspaces do less work when folding and resizing panes. Background tabs keep their content mounted and build header actions when revealed.
- The focused pane stays visible when swapping panes or growing a workspace from zero height changes the tab groups. Leaving the phone switcher still restores the desktop tabs.
- Client source maps account for the React directive. Framework-free types use the platform types available to the app without enabling the DOM library in server builds.
- A dock's header icons are hidden from assistive technology, as a pane's are, so its buttons are read by their names alone.
- Under reduced motion, a tab or pane that a link lands on still flashes: its flash is a fade, and fades move nothing.

### Fixes

- Focus never lands on a pane that isn't on screen: opening a pane here, following a link, undo, Close tabs and merging into a folded group each show the pane they focus, and a new link whose source folds behind it is focused (#133).
- A pane taller than the room folds only what it must, not every pane into one tab group (#134).
- Merging into a tucked pane clears its old tuck, so closing and undoing keeps the new tab group intact.
- `swapWithNext` refuses a pane that isn't on screen, rather than swapping two unrelated panes (#135).
- Undoing a close puts the layout back exactly: the neighbour's reset size, a row that scrolls, and a tucked pane's turn among its home's tabs (#136).

## 0.3.1 · 8 Dec 2026

Non-breaking fixes and opt-in additions: DX helpers, `<PaneHeaderActions>`, modular per-feature CSS entry points, and keyboard/focus/motion fixes. Upgrading from 0.3.0 is changing the version.

### New

- `<PaneHeaderActions>` (`jali-layout/react`): portal-based alternative to `useHeaderActions` that renders header controls from their call site so React contexts created inside a pane reach them.
- Opt-in first-party DX helpers (#37): `persistLayout()` (`jali-layout/persist`), `routerLocation()` (`jali-layout/url`), and `<JaliToasts />`, `useCreateJali()`, and `<PaneLink>` (`jali-layout/react`).
- Modular per-feature CSS entry points (#33): `jali-layout/dialogs.css`, `jali-layout/shelf.css`, `jali-layout/page.css`, and `jali-layout/popout.css` pair with `jali-layout/base.css` so apps only ship CSS for the features they use (`jali-layout/styles.css` remains the all-in-one bundle). Curated-page bar styles, curated-page pane strings, and `<Shelf />` messages no longer ship in bare workspaces.

### Fixes

- F6 and ⇧F6 leave content marked `data-pane-keys="content"` even when the content claims them too, as a terminal (xterm.js) does: Jali now takes them before the content sees them, so a keyboard user is never trapped (#36).
- A dialog (Settings, ⌘K, the chooser, the discard question) whose opener was redrawn or removed while it was open, as a live list redraws its rows, now gives focus to the focused pane when it closes, instead of leaving it on the page.
- Pressing F6 while a pane is in browser full screen now moves DOM focus into the newly focused pane once full screen exits, instead of leaving focus on `<body>` (#103).
- Maximising a pane (or entering one-pane phone mode) while a divider has focus now moves DOM focus into the focused pane instead of leaving it on `<body>` (#104).
- Ending `.is-reshaping` now explicitly sets `transition: none` on `.jali-pane`, cancelling any in-flight resize transition so dividers never reappear over sliding panes (#105).
- Revealing a folded pane that moved to a new projected home clears its previous `overlay.shown` entry and measures scrollable rows as one slot rect, avoiding duplicate `shown` homes and spurious `J009` layout-stability warnings (#106).
- The live-region announcer no longer drops a batch whose debounce timer just fired when a second announcement arrives before React commits the first to the DOM.

## 0.3.0 · 2 Dec 2026

The fixes from an outside review of 0.2.0, and a smaller, explicit contract for framework adapters. For most apps, upgrading is changing the version.

### Upgrading

- **`jali-layout/adapter`** lists only what a framework adapter uses: 119 names, down from 349. The rest were the core's internals, there only for its own tests. An app that imports `jali-layout`, `jali-layout/react` and the feature entries changes nothing. An adapter that used a name now gone: see [docs/MIGRATION.md](docs/MIGRATION.md#migrating-to-030).
- **The store** (`jali-layout/adapter`): `store.guard` is gone (`createJali({ beforeClose })` is unchanged; the store asks it once its first layout is in place), and `store.focusHeld = true` is `store.holdFocus(true)`, read with `store.focusHeld()`.

### What people will notice

- "Not in the current results of …" names the list as the list names itself now (`useTitle`).
- Development messages start with a code and link to its entry in [Troubleshooting](https://jali.ramizrahman.com/guides/troubleshooting#development-warnings): `Jali J103: the panes measure 0 pixels high, …`.

### New

- `jali.kinds`: a kind's definition (`get`), a ref's title (`title`) and what a follower shows (`follow`), with its type `JaliKinds`.

### Fixes

- An instance without a curated page leaves `page`, `item`, `tab` and `open` in the address to your app: its pagination and selected tab survive mounting Jali.
- Unmounting `<JaliRoot>` (a route change) no longer rewrites the next route's address a moment later.
- A page rendered on the server hydrates a returning visitor without a mismatch: settings, drafts and other pane state, a curated page's mode and dragged sizes come back once the panes have hydrated.
- Pane state a pane sets as it mounts is kept when the workspace unmounts.
- A curated page's item `0` reaches `allow.when` and `buttons`, as any other item does.
- The type declarations name the DOM library they use, so a Node program on `jali-layout` typechecks without `lib: ["DOM"]`.
- The npm README's first example gives its root a height, so its panes show.

## 0.2.0 · 30 Nov 2026

The first release after 0.1.0 (0.1.1 was never published; its changes are here). For most apps, upgrading is changing the version: nothing an app writes with `createJali`, `definePane` and `<JaliRoot>` was removed. [Upgrading to 0.2.0](https://jali.ramizrahman.com/get-started/upgrading) goes through it in order; [docs/MIGRATION.md](https://github.com/ramiz-rahman/jali/blob/master/docs/MIGRATION.md#migrating-to-020) has every change with the code before and after.

### Upgrading from 0.1.0

- **`ProfileBase` is now `PageBase`**, the same type. `ProfileBase` still works, deprecated, until a later release.
- **A command of the app's with one of Jali's ids replaces Jali's**: ⌘K lists the app's, and Jali's keys for that id run it.
- **`jali-layout/adapter`** (an adapter for another framework, or a store made by hand) changed: `createJaliStore(env, options)` in place of `createJaliStore(config)`, `JaliConfig` gone, `"single"` is `"onePane"`, `ALONE_CHROME` is `CHROME.alone` with `chromeOf()`, `Frame.paused`, a page's names (`Env.page`, `Env.pageEngine`, `viewOf`, `openedPanes`), and framework-free helpers that moved from the React adapter into core. An app that calls `createJali` changes nothing here.
- **Public option types** now say `| undefined` where an option may be left out, so they type-check under `exactOptionalPropertyTypes`. Code that compiled before still does.

### What people will notice

- A preset shows all its panes, whatever the pane cap; a link opened with no room folds the panes in least use, not the new one (`noRoom: "fold"` keeps the old way).
- Tabs share a short strip down to `--jali-tab-min` (6rem) before it scrolls, and a pane can give a short title for a squeezed tab.
- On touch screens only the focused pane shows its header buttons.
- A pane in error shows its title in the error colour, with no dot.
- Keyboard resize mode ends when focus leaves its pane; Esc leaves full screen; ⌘K ranks its matches and waits at most 2 seconds after its prefix.
- Apps without a curated page or `urlSync()` ship less: no page preferences, no layout codec and none of a page's announcements.
- Jali sets `color-scheme` on its own elements only, and its stacking is set by `--jali-z-dialog`, `--jali-z-menu` and `--jali-z-fullscreen`.

### New

- **Docks (`jali-layout/docks`, `jali-layout/docks.css`, #100)**: app-lifetime panes that live at the workspace's edges (`left`, `right`, `top`, `bottom`), float over the layout (`float`), or pop out into their own window (`out` with `popOut()`), outside the layout tree. Includes `docks()` / `dock()`, `jali.docks` (`open`, `close`, `toggle`, `move`, `resize`, `get`, `list`), `jali.on("dock", ...)`, APG window splitters, shared-edge tabs, phone sheets, personal storage, ⌘K commands, and the "work wins" fit order (docks shrink then float before layout panes fold).
- `createJali({ inset })`: configure the workspace's outer inset (`--jali-inset`) independently of `gap` (defaults to `gap`), allowing flush app frames (`inset: 0`).

- `jali-layout/base.css`: the panes, tabs, dividers and strips without the dialogs, the shelf, curated pages or pop-out windows, about 2 KB smaller than `styles.css`, which is unchanged.
- `useHydrated()` and `<ClientOnly>` for server-rendered pages (Next, Astro, Remix).
- `usePaused()`, which returns `false` outside a pane.
- `useTitle(title, { short })` and the `--jali-tab-min` token.
- Activity marks of an app's own: `<JaliRoot parts={{ activity }}>`, `JaliParts`, `ActivityMarkProps`, and `data-activity`.
- `createJali({ noRoom })` and `openBeside(…, { noRoom, focus })`; a preset's `focus`.
- `jali.model().isShown(id)`, `useIsShown(id)` and `useFollowers(id)`.
- `Menu`, with `MenuProps` and `MenuAt`.
- `copyLink(jali)` resolves to whether the link reached the clipboard; `messages.pane.plainName`; new parts for styling.

### Fixes

Many, from the issues filed after 0.1.0: undo, focus and keyboard handling, the layout engine's fitting, lifecycle and performance, accessibility (forced colours, 24px hit areas) and CSS. MIGRATION.md lists those that change what an app sees.

## 0.1.0 · 25 Nov 2026

The first release on npm, as `jali-layout`: the framework-free core, the React components and hooks (`jali-layout/react`), and the stylesheets.
