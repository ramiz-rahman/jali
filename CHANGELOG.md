# Changelog

What changed in each release of `jali-layout`. A change that needs code changed in an app is also in [docs/MIGRATION.md](docs/MIGRATION.md), with the steps.

A pull request that changes something people will notice adds a line under **Unreleased**. A release turns that section into `## <version> · <date>`, and its text becomes the GitHub Release's notes.

## Unreleased

- Moving a pane leaves the others as they were. The panes it passed used to go back to the top of their scroll, reload their iframes and fade in again (#231). In a browser without `moveBefore`, such as Safari, the pane that moves can still lose its own scroll and reload its iframes.
- A tooltip, menu or popover that an app draws inside a pane with `position: fixed` is placed from the window again. In 0.4.0 it was offset by the pane’s position (#230).
- The first click on a pane’s button counts even when the app’s own icon is drawn again as it is pressed, as an icon that loads late is (#228).
- `listCommands` works where there is no `document`, such as in a Node script or on a server (#229).
- The line under a tab is the tab’s full width as soon as the tab is added. It used to stay 3% short and out of place, because it was measured while the new pane was still growing in (#227).
- The [playground](https://jali.ramizrahman.com/apps/playground/) runs 0.4.0. Its preview can import every module except the Tailwind stylesheet, and there are new examples for [Lite](https://jali.ramizrahman.com/apps/playground/?example=lite), [docks](https://jali.ramizrahman.com/apps/playground/?example=docks) and [floating panes](https://jali.ramizrahman.com/apps/playground/?example=floats).
- The [library comparison](https://jali.ramizrahman.com/compare/benchmarks) measures 0.4.0 and React Resizable Panels 4.28.0, on GitHub’s runners. In the two-editor example, resizing takes 1.2 times as long as Dockview, down from 1.9 times in 0.3.1. The download is 108.8 KiB, up from 101.5.

## 0.4.0 · 23 Dec 2026

Jali now supports three ways to build a React layout. Start with a fixed split, add your own controls or let people arrange a full set of tools around their work.

[Try the playground](https://jali.ramizrahman.com/apps/playground/) · [Explore six apps](https://jali.ramizrahman.com/examples) · [Read the quickstart](https://jali.ramizrahman.com/get-started/quickstart)

### Choose a React layout

| If you need                                         | Start with                               | What you get                                                                                               |
| --------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| A fixed set of panels                               | `LiteRoot` from `jali-layout/lite`       | Resizable splits, folding tabs, keyboard controls and optional saved sizes. Import `jali-layout/lite.css`. |
| Your own pane controls                              | `CompactRoot` from `jali-layout/compact` | A persistent layout with a pane toolbar. Supply the controls and import `jali-layout/compact.css`.         |
| Built-in controls for opening and rearranging panes | `JaliRoot` from `jali-layout/react`      | The full layout with optional docks, floating panes and pop-out windows.                                   |

### Upgrading from 0.3.1

Existing React apps can keep their imports and saved layouts. If you switch to Lite, use a fresh storage key for its size and tab preferences (#145). Lite follows light and dark mode and reads the same `--jali-*` colour tokens.

**Custom adapters** that call `store.actions.arrive` or `store.actions.openMergeChooser` directly now need the corresponding feature. Enable `urlSync()` for the first and `chooser()` for the second. Without it the action returns `unavailable`. Use `jali.setLayout` to restore a layout from your own storage. [Read the adapter migration notes](https://github.com/ramiz-rahman/jali/blob/master/docs/MIGRATION.md#optional-steps-in-custom-adapters).

### Arrange tools around your work

- [Docks](https://jali.ramizrahman.com/learn/docks) keep tools such as an inspector or console along an edge. Import `jali-layout/docks.css` and use `docks()` and `dock()` from `jali-layout/docks`. Docks remember their sizes, share an edge as tabs and can float or pop out. They shrink or float before the main panes fold. `useDock(id)` keeps a button of your own up to date. Use `jali.docks` to manage them and `jali.on("dock", ...)` to observe changes (#100).
- `floats()` adds a **Float** button to each pane's header. A floating pane sits over the others, moves by its header, resizes from any side and works from the keyboard. Its position is part of the layout, so a link can share it. On phones it opens as a sheet (#143). Import `jali-layout/floats.css`.
- `popOut()` can open several panes independently, including ordinary browser windows in Firefox and Safari (#144).
- Set `inset: 0` in `createJali` to remove the outer margin while keeping the gaps between panes. The default follows `gap`. Use `--jali-inset` in CSS.
- Press **⌘K** then **⌘J** to jump to a pane that needs attention, or call `jali.actions.focusNext({ activity: "needs-you" })` (#147).

### Beyond React

- `mountWorkspace` from `jali-layout/vanilla` renders panes and a keyboard-accessible toolbar without React. See [Field notes](https://github.com/ramiz-rahman/jali/blob/master/examples/data-studio/vanilla.html) (#146).
- `defineWorkspaceElement()` registers `<jali-workspace>` for plain HTML, Vue, Angular, Svelte and Lit. Supply `jali`, `renderPane` and a toolbar label. The module is safe to import on the server (#204).
- React and Lite now work in open shadow roots. Keyboard shortcuts, focus, modals, menus, accessible labels and `:host` theme tokens respect the shadow boundary (#204).

### Learn and experiment

- [Choose a starting point](https://jali.ramizrahman.com/get-started/choose) compares `LiteRoot`, `CompactRoot`, `JaliRoot` and `<jali-workspace>`, with a small example of each.
- The [playground](https://jali.ramizrahman.com/apps/playground/) uses Jali Lite for the editor and live preview. Edit TypeScript and CSS, share changes or download a Vite project.
- The [API reference](https://jali.ramizrahman.com/reference/overview) starts with a single-file React app. Search for a hook or link straight to an option such as [`keyboard.scope`](https://jali.ramizrahman.com/reference/core#createJali.keyboard.scope).
- [Migration guides](https://jali.ramizrahman.com/migrate) cover Dockview, FlexLayout, Golden Layout and React Resizable Panels. Each includes an editable example and a way to check the result.
- The [comparison workflow](https://github.com/ramiz-rahman/jali/actions/workflows/compare.yml) measures six libraries on demand and on pull requests that change the benchmark. It publishes a job summary and a `compare-results` artifact (#204).

### Keyboard, focus and motion

- Tab reaches a pane’s header actions in one stop. Use the arrow keys, Home and End to move between them (#204).
- Restore, Exit full screen and Bring back stay visible when active. Maximise and Restore expose their pressed state, including in docks. Forced colours use the system highlight.
- The new `--jali-ease` and `--jali-duration` tokens control pane, drop zone and peek transitions. The default duration is 160 ms. Reduced motion keeps only fades. Set `--jali-duration: 0s` to disable transitions.
- After a close, move, tuck, swap, merge or undo, the focused pane stays visible. Following a link reveals its target even when the source folds behind it (#133).
- A tab's icon keeps its size when its strip is short of room. Only the title gives way.
- Page tabs still respond to the keyboard after a drag. Double-clicking a tab preserves its size. Shelf controls and primary buttons show focus. Toasts use persistent live regions, and screen readers announce dock controls by name.

### Next.js and strict content policies

- `useCreateJali` keeps the workspace while React hides it. Next.js hides the routes people leave, and the workspace no longer stops answering when they come back.
- `routerLocation()` waits for `<JaliRoot>` to mount before it writes to your router. An instance made in a component no longer navigates during a render.
- A server-rendered workspace works under `style-src 'self'`. Dividers no longer cover the panes when the policy drops the HTML's `style` attributes.
- Popped-out windows keep the page's styles under such a policy, and fonts and images named relative to a stylesheet load there.

### Layout and history fixes

- A server-rendered workspace without a `size` hydrates on a phone. It used to render for the phone's size at once, which didn't match the server's HTML.
- Initial layouts and Lite keep their starting panes even when the count exceeds the default `paneCap` of eight. An explicit or saved cap takes precedence. Changing the cap applies immediately (#204).
- Opening or replacing a layout respects the active tab. F6 can leave a maximised pane. Back and Forward work after startup and paired router writes.
- Turning a phone sideways keeps the pane you are in on screen. It could fold away or go behind a tab, and typing stopped.
- Opening a list's row on a phone goes to its following detail. It used to stay on the list, and a second tap turned **Following** into **Kept**. With `noRoom: "fold"`, opening a link never leaves the source.
- Opening a tucked pane restores a maximised dock to its edge (#197). Closing docks restores focus and pop-out content, and popping one out hands focus back to the pane you were in. Resizing preserves full screen, phone sheets contain keyboard focus and dock measurements wait for hydration.
- Clicking a page tab while a view is maximised restores the layout in the address too. A reload used to maximise the view again.
- Showing a hidden pane while another is maximised no longer logs `J009` in development when the two panes have different minimum sizes.
- A tall pane folds only the neighbours it needs to (#134). Returning from the phone switcher restores desktop tabs, including after a zero-height resize.
- Merging into a tucked pane clears its old tuck. Undoing a close restores the previous sizes, scrolling rows and tab order (#136). `swapWithNext` refuses a hidden pane (#135).

### Rendering and package size

- Resizing a tiled layout updates pane and divider positions directly. Dragging a divider in a simple split previews the two adjacent branches and commits the new tree on release. Narrow headers update independently of editor content, and hover grips load on first use (#221).
- In our 64-pane grid, six window resizes take **91 ms** of main-thread time, down from **523 ms** in 0.3.1. The divider drag sequence takes **412 ms**, down from 585, and a cold start 42 ms, down from 52. These are medians of six local runs per build in Chrome 159 with `node tooling/workspace-bench.mjs --grid64`, with 4× CPU throttling for the interactions. The [two-editor comparison](https://jali.ramizrahman.com/compare/benchmarks) measures published packages separately.
- With `holdWhileResizing: true`, heavy pane content now keeps its size during window and container resizes as well as divider drags. It reflows when resizing settles.
- Pane headers reuse measurements. Flat rows with equal minimum widths skip redundant fold searches (#127). Background tabs keep content mounted and build header actions when shown.
- Resizing no longer raises the browser's `ResizeObserver` loop notice, which development overlays show as an error. The observer schedules measurements for the next animation frame (#213), and a tab strip given its room back is the right width at once.
- Menus, filtered dialogs and right-to-left scrollers now use current React dependencies (#204).
- The build compresses core and React without adding runtime dependencies. Apps can omit unused URL sync and chooser actions. [Compare measured bundle sizes](https://jali.ramizrahman.com/get-started/why-jali#what-it-costs) (#145).
- Client source maps account for the React directive. Framework-free server builds can use the platform types available without enabling the DOM library.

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
