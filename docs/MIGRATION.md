# Unreleased

## Fixed panes with Lite

Existing imports and saved layouts continue to work. For a fixed set of panels use `LiteRoot` from
`jali-layout/lite` and import `jali-layout/lite.css`. Supply the initial tree and a title and React content
for each pane id. Give Lite a fresh storage key because its size and tab preferences have their own format.
The full instance, commands, URL sync and features stay on the existing entries.

## Optional steps in custom adapters

Apps using the standard React adapter need no changes. If you call the store through `jali-layout/adapter`,
`store.actions.arrive` now requires `urlSync()` and `store.actions.openMergeChooser` requires `chooser()`
(or the adapter's `chooserFeature()`). Without the corresponding feature, both `can` and the action return
`{ ok: false, reason: "unavailable" }`. For restoring a layout from your own storage, use `jali.setLayout`.
A custom URL writer still receives the layout with private parameters removed.

# Migrating to 0.3.0

From 0.2.0. Nothing changes for an app that imports `jali-layout`, `jali-layout/react` and the feature entries.

## `jali-layout/adapter` lists what an adapter uses

The entry kept every name of the core's that its own tests imported. It now lists the public API and what the React
adapter, the package's entries, the docs site, the examples and the size gate use: 119 names. A test in the repo
reaches an internal from its own module (`../src/…`); `packages/react/tests/public-api.test.ts` fails on a name in the
entry that nothing outside the core uses. Names that only the old list used are no longer exported from their module
either, and five that nothing used are gone (`PANE_CONTROLS`, `isEditable`, `paneTitleId`, `readParams`, `asItem`).

An adapter that used a name that is gone: open an issue saying what for, and it comes back as part of the contract.

## The store

| Before                                          | After                                                                                                                       |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `store.guard = beforeClose`, after `boot`       | `StoreOptions.beforeClose`, asked once `boot` marks the store ready (`store.ready()`)                                       |
| `store.focusHeld = true`                        | `store.holdFocus(true)`; `store.focusHeld()` reads it                                                                       |
| `UrlWriter`: `write`, `href`, `cancel`, `flush` | also `drop()`: the instance stopped (`<JaliRoot>` unmounted), so a write still waiting is dropped                           |
| —                                               | `store.beginHydration()`, `endHydration()`, `kept()` and `serverState`: hydrating a server's HTML (`<JaliRoot>` calls them) |

# Migrating to 0.2.0

From 0.1.0, the release on npm before it. 0.1.1 was never published; its notes are part of these. The docs site's
[Upgrading to 0.2.0](https://jali.ramizrahman.com/get-started/upgrading) puts the same changes in the order an
app meets them.

## Core restructure (`jali-layout/adapter`)

The core's options are written down once, and the store takes them in two parts: what its env holds and what only the
store reads. Nothing changes for an app that calls `createJali`; an adapter or a test that makes a store by hand
changes its call.

| Before                                                                                            | After                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createJaliStore(config: JaliConfig)`, one object                                                 | `createJaliStore(env: EnvOptions, options?: StoreOptions)`                                                                                                                                                                  |
| `JaliConfig`                                                                                      | gone: `EnvOptions` (kinds, page, presets, the chrome's options, `messages`, `gap`) and `StoreOptions` (`preset`, `url`, `sync`, `storage`, `id`, `initial`, `settings`, `keyboard`, `focusPane`, `unstable`, `beforeClose`) |
| `JaliConfig.initial: Partial<UiState>`                                                            | `StoreOptions.initial: { layout?, area? }`, all an instance was ever given. A reading direction is `EnvOptions.dir`                                                                                                         |
| `JaliConfig.url`: the app's writer or the `urlSync()` feature's, told apart by the methods it has | `StoreOptions.url` (a writer of the app's own) or `StoreOptions.sync` (the feature's `UrlSync`). `store.sync` is the feature's address, `store.url` the writer in use                                                       |
| `Feature.address` gave a `UrlWriter`                                                              | a `UrlSync`                                                                                                                                                                                                                 |
| `Env.messages` was optional                                                                       | always there: the store resolves the words                                                                                                                                                                                  |
| `Presentation`: `"tiled" \| "single"`, and `CHROME.single`                                        | `"tiled" \| "onePane"`, and `CHROME.onePane`: one pane at a time (a phone) is no longer named like a curated page's Single view                                                                                             |

```ts
// Before
const store = createJaliStore({
  kinds,
  name: "Shop",
  features: [palette()],
  id: "shop",
  storage: memoryStorage(),
  initial: { layout, area: { width: 0, height: 0 } },
});

// After
const store = createJaliStore(
  { kinds, name: "Shop", features: [palette()] },
  { id: "shop", storage: memoryStorage(), initial: { layout, area: { width: 0, height: 0 } } },
);
```

## A curated page's names

Inside Jali a curated page's definition is now its `page`, its engine its `pageEngine`, one of its views a view, and the
panes opened from links its opened panes. One name an app can see changes, and keeps its old name for now; the others
are the adapter's. Links, stored layouts and the state's fields (`page.profile`, `page.tab`, a pane's `role`, `?open=`)
are as they were.

### `jali-layout`

| Before        | After                                                                                   |
| ------------- | --------------------------------------------------------------------------------------- |
| `ProfileBase` | `PageBase`, the same type. `ProfileBase` still works, deprecated, until a later release |

### `jali-layout/adapter`

| Before                                                             | After                                                |
| ------------------------------------------------------------------ | ---------------------------------------------------- |
| `Env.profile`: the page; `Env.page`: its engine                    | `Env.page`: the page; `Env.pageEngine`: its engine   |
| `EnvOptions.profile`                                               | `EnvOptions.page`                                    |
| `roleOf(profile, id)`                                              | `viewOf(page, id)`                                   |
| `investigation(panes)`                                             | `openedPanes(panes)`                                 |
| `OpenPage.investigation`, and `readSearch(...).page.investigation` | `OpenPage.opened`, and `readSearch(...).page.opened` |

## React restructure

What an app writes with `jali-layout/react` changes only where a row below says so. The rest is for an adapter or a
test that reads `jali-layout/adapter`.

| Before                                                                          | After                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Frame` (`frames()`, `placement()`) left an adapter to work out pausing         | `Frame.paused`: hidden, covered by a zoomed pane, or scrolled out of view. A `Frame` made by hand must say it                                                                                                                          |
| `ALONE_CHROME`, and an adapter telling a lone pane by `chrome === ALONE_CHROME` | `CHROME.alone`, and `chrome.alone`                                                                                                                                                                                                     |
| A curated page's Single view (its header hidden) was the adapter's own flag     | `chromeOf(placement, pageSingle)` gives the frames' chrome: `CHROME.tiled`, `onePane`, `alone`, or `pageTiled` and `pageOnePane` in Single view. `Chrome` has `alone`, `header` (`"shown" \| "hidden"`), `menu`, `follow` and `rename` |

### Commands with Jali's ids

- **An app command with one of Jali's ids replaces Jali's** (`createJali({ commands })`): ⌘K lists the app's in
  its place, and Jali's keys for it run the app's. This has been so since 27 Nov; 0.1.0's docs said Jali's won. An
  app that gave a command a Jali id and relied on Jali's still showing renames its own.

  ```ts
  // Now: this is the one "Reset layout" in ⌘K, and Jali's key for layout.reset runs it.
  commands: [{ id: "layout.reset", title: "Reset layout", group: "Layout", run: forgetAndReset }];
  // To keep Jali's beside it, give yours an id of your own.
  commands: [{ id: "studio.reset", title: "Reset layout", group: "Layout", run: forgetAndReset }];
  ```

## Core state and keyboard fixes

Behaviour an app can see changed where a fix made a key, a mode or a stored draft end when it should. No name changed.

| Before                                                                                                                                 | After                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| After ⌘K, the chord's second step was waited for until the next key, however late                                                      | the wait ends when the palette ⌘K opened closes, on a click, when the window loses focus, or after 2 s for a prefix that opened no palette |
| Keys typed while an input method composes text (`isComposing`, keyCode 229) could run pane commands, and Esc left a maximised pane     | the input method's: Jali takes none of them                                                                                                |
| Escape with one pane on the full screen did nothing                                                                                    | leaves full screen                                                                                                                         |
| Resize mode stayed on after its pane closed or was tucked, taking arrows, Enter and Esc page-wide                                      | ends when focus leaves its pane or the maximised pane changes                                                                              |
| Full screen stayed set after its pane closed                                                                                           | ends with its pane, or when the pane is no longer maximised                                                                                |
| ⌘K opened the palette behind "Discard unsaved changes?"                                                                                | does nothing while that question is open                                                                                                   |
| Discard left a draft saved by an earlier page load in storage, so a reload brought it back                                             | removes it, whichever load saved it, while it is still of the same object                                                                  |
| `browserStorage` and `memoryStorage` had no `remove`: the old `pane-state` and `pane-state-of` keys were written `"{}"` at every start | both have `remove`, and the old keys are removed. A port of your own without `remove` has them emptied once, then left alone               |

## Layout engine fixes

Fixes in the layout engine that an app can see. No name changed.

| Before                                                                                      | After                                                                                   |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `tuck(id)` on a pane in a row that scrolls: `{ ok: true }`, with the pane left where it was | refused `blocked` ("… can't be tucked"); a pane in a row that scrolls is no tuck's home |

### `jali-layout/adapter`

| Before                                                    | After                                             |
| --------------------------------------------------------- | ------------------------------------------------- |
| `TuckRefusal`: `"missing" \| "tab" \| "hidden" \| "last"` | also `"strip"`: the pane is in a row that scrolls |

## CSS fixes

| Before                                                                    | After                                                                                                               |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Jali set `color-scheme: dark` on the page's root when the system was dark | on `[data-jali]` and `[data-jali-layer]` only; a light-only host's own controls stay light                          |
| The shelf's chips read the host's `--bg`                                  | they read only `--jali-*` tokens                                                                                    |
| Stacking fixed in CSS (dialogs 100, menus 60, full screen 50 inline)      | `--jali-z-dialog`, `--jali-z-menu`, `--jali-z-fullscreen` set them; a maximised pane in a strip is under the peek   |
| The shelf's +N list was inside the shelf                                  | it is in the instance's layer, so a clipping status bar no longer hides it. Style it as before (`.jali-shelf-menu`) |

## What the example apps asked for

Additions, and four changes an app can see. Nothing is renamed or removed.

### Added

| Where                 | What                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `jali-layout`         | `jali.model().isShown(id)`: whether a pane is on screen                                                                                                                  |
| `jali-layout`         | `openBeside(pane, ref, { focus: false })`: focus stays where it is (`OpenBesideOptions.focus`)                                                                           |
| `jali-layout`         | `messages.pane.plainName(list)`: the name of a plain link's toggle ("Opened from Orders")                                                                                |
| `jali-layout/react`   | `useIsShown(id)` and `useFollowers(id)`                                                                                                                                  |
| `jali-layout/react`   | `Menu`, with `MenuProps` and `MenuAt`: a menu of your own that works as Jali's do and opens in its layer                                                                 |
| Parts                 | `.jali-pane[data-framed]`; `[data-jali][data-dragging]` (`pane`, `row` or `column`); `.jali-tab-menu-title`, `.jali-menu-keys`, `.jali-tab-menu-check`, `.jali-menu-sep` |
| `jali-layout/adapter` | `DomPort.dragging(what, divider, root)`: the instance's root, as a third argument a port may ignore                                                                      |

### Changed

| Before                                                                             | After                                                                                                   |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| An app command with one of Jali's ids was dropped, keys and all                    | it replaces Jali's command in ⌘K and on its keys (Jali's buttons and menus still run Jali's action)     |
| ⌘K listed what matched in its own order                                            | title start, then a word's start, then inside a word, then the id or group alone; each in its own order |
| A plain link's follow toggle said **Following**                                    | the icon alone (`data-follow="plain"`, unchanged), named "Opened from …"                                |
| A tab kept its whole title, and a short strip scrolled the others away behind "+N" | tabs share the strip down to 6rem each, the longest titles shortened first; then it scrolls             |

# Migrating to the stabilisation's final review (23 Nov 2026)

Behaviour an app can see changed where the final review's fixes made an action do what it says. No name changed.

| Before                                                                                                                         | After                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `toggleZoom(b)` while `a` is maximised: restored everything                                                                    | maximises `b`                                                                                                                            |
| New tab here (`newTab`) in a curated page's Single view: succeeded, with the tab hidden by Single view's chrome                | refused, as `addTab` is                                                                                                                  |
| A close whose `beforeClose` closed those panes itself: `not-found`                                                             | `{ ok: true }`. Only a close; an `openHere` whose pane the host closed is still refused                                                  |
| On a curated page, a close that leaves no view in front (Close other tabs, closing an opened pane whose tab hid the last view) | a view behind a tab is brought forward; failing that, refused `last-pane`. Close other tabs hides views, never closes them               |
| A page link's `zoom` on an opened pane: its id, which named another record after a reload                                      | its place among the link's opened panes (`zoom=~2`); a view id starting with `~` is written `~~…`                                        |
| Pane-state records: `{ of, values, at }`                                                                                       | also `by`, the instance that wrote it; an instance removes only its own. Records stored before carry none and are never removed by a tab |

## `jali/adapter`

| Before                                     | After             |
| ------------------------------------------ | ----------------- |
| `can(store, name)` with a name no step has | refused `invalid` |

# Migrating to the stabilisation step 7a (23 Nov 2026): a designed read API

`jali.get()` and `jali.model()` return Jali's own shapes, which hold only what an app reads; the engine's state, model,
geometry and `env` are behind `jali/adapter`. `listCommands` keeps its array until something it lists changes.

## `jali`

| Before                                                                                                                                                                                                                                                              | After                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jali.env`                                                                                                                                                                                                                                                          | removed. `jali.presets` for the presets (`{ id, label }[]`); `model().paneOf(ref)` for `env.kinds.sameObject`; your own config for the app's name, the page's `itemNoun` and the like                                                                            |
| `jali.env.presets`                                                                                                                                                                                                                                                  | `jali.presets`                                                                                                                                                                                                                                                   |
| `jali.env.kinds.sameObject(p.ref, ref)` over `model().panes`                                                                                                                                                                                                        | `jali.model().paneOf(ref)`                                                                                                                                                                                                                                       |
| `JaliState` was the engine's state picked: also `peekSource`, `area`, `dir`, `recent`, `paletteOpen`, `settingsOpen`                                                                                                                                                | `JaliState { layout, page, view, presetId, selection, settings, unsaved, activity, resizeMode }`, the same object while none changed. Those six are gone: they are the engine's                                                                                  |
| `jali.get().view` was the whole `ViewState` (`scroll`, `focusHistory`)                                                                                                                                                                                              | `{ focused?, zoomed?, peek? }`. Where a row came to rest is in the address (`scroll`)                                                                                                                                                                            |
| `JaliModel` was the engine's model: `resolved`, `content`, `flat`, `outOfView`, `visible`, `flatVisible`, `groups`, `stackOf`, `tuckOf`, `shownWith`, `shelf`, `folded`, `off`, `onScreen`, `onePane`, `stacked`, `title(id)`, `layout`, `env`                      | `JaliModel { panes, pane(id), paneOf(ref) }`                                                                                                                                                                                                                     |
| `model().visible.includes(id)`, `!model().resolved.panes.find((b) => b.id === id)?.hidden`                                                                                                                                                                          | `model().pane(id)?.where === "shown"` (a pane scrolled out of its row's window, or behind a maximised pane, is `"hidden"`; one pane at a time, only the one on screen is shown)                                                                                  |
| `model().folded`                                                                                                                                                                                                                                                    | `model().panes.filter((p) => p.where === "folded")`                                                                                                                                                                                                              |
| `model().shelf`, `model().tuckOf(id)`                                                                                                                                                                                                                               | `p.where === "tucked"` for where a pane is; `get().layout.overlay?.tucks` for every tucked pane, shown or not                                                                                                                                                    |
| `model().off`, `model().onScreen`                                                                                                                                                                                                                                   | `get().layout.overlay?.hidden`; `panes` without those                                                                                                                                                                                                            |
| `model().title(id)`                                                                                                                                                                                                                                                 | `model().pane(id)?.title`                                                                                                                                                                                                                                        |
| `model().stackOf(id)`                                                                                                                                                                                                                                               | the stack in `get().layout`; `where: "tab"` for a pane behind another tab                                                                                                                                                                                        |
| `model().resolved.panes[i].rect`                                                                                                                                                                                                                                    | `pane.box`: where it is while shown, from the top left of Jali's root; `null` while it isn't                                                                                                                                                                     |
| `PaneOf` was the layout's pane node: `role`, `priority`, `size`, `born` too; `follows`, `kept`, `pinned` only when set                                                                                                                                              | `PaneOf { id, ref, title, where, focused, box, selected?, linkedTo?, follows, kept, pinned }`, the last three always booleans                                                                                                                                    |
| `listCommands(jali): ListedCommand[]`, a new array each call                                                                                                                                                                                                        | `readonly ListedCommand[]`, the same array (and entries, and each instance command's `run`) until something it lists changes: `useSyncExternalStore(jali.subscribe, read, read)` with `read = () => listCommands(jali)` (the same read is the server's snapshot) |
| `layout` (the namespace), `Env`, `Preset`, `Group`, `TuckedEntry`, `PaneKinds`, `PaneKind`, `KindRegistry`, `LayoutContext`, `FitOptions`, `ResolvedLayout`, `ResolvedStack`, `PaneBox`, `DividerBox`, `ScrollerBox`, `ShelfEntry`, `StackPair`, `Hinge`, `Spacing` | `jali/adapter` (it may change in any minor version)                                                                                                                                                                                                              |
| `TuckRecord` from `jali/adapter`                                                                                                                                                                                                                                    | also from `jali` (`Overlay.tucks` names it)                                                                                                                                                                                                                      |

## `jali/react`

| Before                                         | After                                                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `useJaliState(select)` over the engine's state | over `JaliState`: a selector re-renders only for what it picked, never for the engine's own writes                                          |
| `useJaliModel()` over the engine's model       | over `JaliModel`: `useJaliModel((m) => m.pane(id))` re-renders only when that pane changes                                                  |
| `useJali().env`                                | `useJali().presets`; see `jali.env` above                                                                                                   |
| `useJaliCommands()` (internal since step 1)    | removed: `useSyncExternalStore(jali.subscribe, read, read)` with `read = () => listCommands(jali)` (the same read is the server's snapshot) |

## `jali/adapter`

| Before                                                      | After                                                                                                          |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| the engine's state and model through `jali.get()`/`model()` | `storeOf(jali).get()` and `storeOf(jali).model()` (`UiState`, `Model`), unchanged                              |
| `jali.env`                                                  | `storeOf(jali).env`                                                                                            |
| —                                                           | `publicModel(env)`: the projection `jali.model()` reads through, for an adapter that projects the model itself |

# Migrating to the stabilisation step 5 (23 Nov 2026): safe ids, a rename's object, copies at the door

Ids that name something on every object are refused where ids enter; a rename ends with its object; what an app hands
Jali is copied.

## Behaviour

| Before                                                                                                   | After                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a pane or node id `__proto__`, `constructor` or `prototype` was valid                                    | refused: `pane(ref, { id })` throws in development; `setLayout` is `"invalid"`; a saved layout or preset holding one gives way to the next fallback; a link holding one is unreadable (the instance opens its fallback). A kind with such a name gets a generated id with a suffix (`constructor-2`) |
| the rename field stayed open when its pane came to show another object, and Enter saved onto the new one | the field closes, the text is dropped and focus goes back to the pane; a save already running still calls `rename.run` for the object the field was opened on                                                                                                                                        |
| a ref, params or a layout the app edited after passing it in changed Jali's state                        | copied as the action is called (`jali.actions`, `setLayout`, `createJali` layout and presets); edits afterwards change nothing                                                                                                                                                                       |
| in development, refs and the peek in the state and layout were not frozen                                | frozen with the rest: `jali.get().view.peek.params.id = 1` and `jali.getLayout()…ref.params.id = 1` throw                                                                                                                                                                                            |

## `jali/adapter`

| Before                                                             | After                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `store.get().renaming: NodeId \| null`                             | `{ pane: NodeId; object: string } \| null`: the pane, and the object key (`objectKey`) it showed when the rename began; the core clears it when that pane's object changes or the pane goes. A field reads `renaming?.pane`; its save uses the ref the session began on, never the pane's current one |
| `store.actions.endRename(pane)`                                    | unchanged: ends the rename only if it is that pane's                                                                                                                                                                                                                                                  |
| `layout.validate` accepted any 1 to 128 character id of `\w . : -` | also refuses `__proto__`, `constructor` and `prototype`                                                                                                                                                                                                                                               |

# Migrating to the stabilisation step 4 (23 Nov 2026): a step owns its check; one link encoder

What an action needs is checked in one place, and everything that offers it asks the same check. Every address Jali
writes reads back whole.

## Behaviour

| Before                                                                                                       | After                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `toggleZoom()` with one pane, `closePeek()` with no peek, `page.setMode` to the mode in use: `{ ok: true }`  | `"nothing-to-do"`, and their ⌘K commands greyed out                                                                            |
| `page.open()` with the page open, `page.leave()` with none                                                   | `"nothing-to-do"` (an item or view asked for still opens it)                                                                   |
| `moveOutOfRow` for a pane in no row: `{ ok: true }`                                                          | `"unavailable"`                                                                                                                |
| Move tab left/right at the end of its group: offered, then said so                                           | greyed out in ⌘K and the menu, with the reason; the key says it                                                                |
| Close on the last pane from a key: silent                                                                    | says "The last pane stays open", as the action does                                                                            |
| `runCommand` of a command that can't run: silent                                                             | says why, when Jali has words for it                                                                                           |
| a tab menu's Move right moved to the index after where the tab was when the menu opened                      | one place right of where it is now; Pin and Unpin set the value shown                                                          |
| a curated page's 33rd opened pane opened, and its link dropped it                                            | refused `"blocked"`, nothing written                                                                                           |
| a starting layout larger than a link failed validation, or wrote an address no instance reads                | it opens; its address is left unwritten until it fits (development warns once); `setLayout` of one is `"blocked"`, not invalid |
| from Single view with `allow: { open: false }`, a drag or ⌥-click of a view Split view's design shows worked | refused `"not-allowed"`, with no drop target, preview or hint                                                                  |

## `jali`

| Before                                                                    | After                                                                                         |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `TabMenuItem.run(): void`                                                 | `run(pane: { id; ref }): void`: the pane as it is when chosen; not called once it has closed  |
| `UrlWriter.linkText?(layout)`                                             | removed: a writer of your own writes its own text, which no limit of Jali's measures          |
| `layout.validate(layout, kinds, { params })`                              | also `limits` (default `true`): `false` checks a layout of your own without what a link holds |
| `messages.page.tabTipOff(view, altClick)`, `tabTipSingle(view, altClick)` | `altClick` is undefined where the view can't be placed beside: say only what a click does     |

## `jali/adapter`

| Before                                                                                | After                                                                                                                                     |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `allows`, `notAllowed`, `dividerAllowed`, `canRename`, `checkTuck`, `checkPeekBeside` | `can(store, name, ...args)`: the step's own gate (`{ ok: true }` or its refusal), without running it                                      |
| a step: `(x, ...args) => Outcome`; `STEPS[name]` a function or `[fn, action]`         | `Step { control?, check?, run }` (`StepArgs` unchanged); `stepOf(name)` returns `[Step, action]`; `PageEngine`'s steps are `Step`s too    |
| `CommandDef { check?, run }`                                                          | `CommandDef { step?, args?, run? }`: available exactly when `can(store, step, ...args(store))` is                                         |
| —                                                                                     | `chooseMenuItem(store, pane, item)`: runs a menu item with the pane as it is now                                                          |
| `UrlSync` without `measure`                                                           | `UrlSync.measure(state)`: the length of its own params for that state, as it would write them                                             |
| —                                                                                     | `UrlSync.readWith(kinds)`: the instance gives its kinds once, and the writer writes only an address its reader reads back whole with them |

# Migrating to the stabilisation step 3 (23 Nov 2026): undo reverses the operation

Undo puts closed panes back into the layout as it is now, instead of putting back the layout from before the close.
No public action changes its name or arguments; what changes is what Undo and "Back to …" leave on screen.

## Behaviour

| Before                                                                                                           | After                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Undo of a close put back the whole layout from before it: panes opened, pinned, resized or moved since were lost | each closed pane goes back to its slot (same parent, position, size, tab group), else beside the neighbour it had, else at the end; everything since stays |
| a pane the host removed (`remove`) after the close came back with its Undo                                       | it stays gone; `remove` of a pane only Undo could bring back (by its id or object) takes it out of Undo, and is `"not-found"` only when there is none      |
| Undo of a close could show an object twice, when it had been opened again meanwhile                              | that pane is left out (alone of its batch); a scratch pane, being its own, still comes back                                                                |
| a closed pane whose id a new pane took came back under that id, and the new pane went                            | both stay: the closed pane comes back under a new id, with its pane state                                                                                  |
| "Back to …" put back the layout from before the first link, unless the views had been rearranged                 | it closes the opened panes; the views keep their sizes and whatever was done to them meanwhile; Undo reopens only the opened panes                         |
| a link opened on a curated page evened out the widths of the views beside it                                     | they keep their sizes, and the opened pane takes the mean of theirs                                                                                        |

## `jali`

| Before                                                                   | After                                                                                                 |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `PageState.before` (the layout "Back to …" returned to)                  | removed: nothing is stored for "Back to …"; a `UrlWriter` of your own no longer sees it in `UrlState` |
| `layout.close(...)` and `layout.closeOthers(...)` always returned `undo` | `undo` only when a pane closed, and it records the operation (see `jali/adapter`)                     |

## `jali/adapter`

| Before                                                  | After                                                                                                                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UndoEntry { kind; before: { layout; view }; tucked? }` | `{ kind: "close" \| "closeOthers"; closed: ClosedPane[]; sizes: SizeChange[] } \| { kind: "tuck"; tucked }`: each closed pane, its slot (`SlotLevel[]`), and the panes linked to it |
| `ownedPaneState(s, kinds, layouts)`                     | `ownedPaneState(s, kinds, layout, closed?)`: the live layout, and the closed panes Undo could bring back                                                                            |
| `pruneUndo(stack, layout)`                              | `pruneUndo(stack, layout, kinds?)`: with `kinds`, it also drops closed panes whose object is open                                                                                   |

# Migrating to the stabilisation step 2 (23 Nov 2026): the commit model

An action is a proposal until it commits, it makes one history write, and the address is written less often. No
public name changes; what changes is when things happen. Data Studio's `beforeClose` and the examples needed nothing
but tests that read the address straight after a replace.

## Behaviour

| Before                                                                                                  | After                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| an action your `beforeClose` runs while it answers at once waited, returning `"pending"` with `settled` | it happens at once and returns its real result; the change being decided is worked out again afterwards (asking again only if it would now lose other work)             |
| its events came after the change being decided                                                          | they come first: it was made first                                                                                                                                      |
| a draft or unsaved mark the guard reported was lost when the discard question held the change           | it stays; Keep editing leaves it, and closing again asks again                                                                                                          |
| a guard that destroyed the instance still saw the change happen, or a `settled` that never resolved     | the change is `"unavailable"`, nothing is told, and every `settled` resolves                                                                                            |
| `destroy()` settled an open question (`beforeClose`, "Discard unsaved changes?") as `"kept"`            | as `"unavailable"`                                                                                                                                                      |
| `destroy()` from a listener let the batches still to be told go out                                     | nothing more is told to `on` or `subscribe`                                                                                                                             |
| each part of an action, and the URL feature around arrivals, wrote the address                          | one write per action, after it commits, the strongest of its parts (push > replace > debounce); a held action writes nothing until it lands, and nothing if it doesn't  |
| a broken link's fallback wrote the address, toast and announcement before `beforeClose` allowed it      | all three come with the fallback, once it is allowed                                                                                                                    |
| a drag with edge scrolling replaced the history entry about ten times a second                          | nothing is written during a gesture; once, when it ends                                                                                                                 |
| a replace was written at once                                                                           | at once if 250 ms have passed since the last, else in the next slot, the latest winning (a test reading the address advances its timers 250 ms); a push writes it first |
| a history write the browser refused (Safari's `SecurityError`) threw from the action                    | it is dropped with one development warning; the address lags until the next write, and the action still happens                                                         |

## `jali/adapter`

| Before                                                                                | After                                                                                                                                                                 |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ApplyIO` with `set`, `restore`, `snapshot`, `host`, `later` and an optional `signal` | `ApplyIO` with `snapshotOf(s)`, `reduce(s, patch)`, `publish(state, effects)` and a required `signal`: `apply` works an action out on its own copy, then publishes it |
| `Change` without `history`                                                            | `Change.history`: the history mode the change writes when it commits, in place of its op's                                                                            |
| `store.apply` from inside `beforeClose` returned `"pending"`                          | it commits at once                                                                                                                                                    |
| —                                                                                     | `UrlSync.hold(on)`: a gesture holds the address (`true`); released (`false`), the write waiting is dropped and the answer says whether there was one                  |

# Migrating to the stabilisation step 1b (23 Nov 2026)

The viewer role becomes the host's `allow`, and the peek leaves the address. Loan review was the only example that used the viewer role; it now passes `allow: { open: false }` for its officer persona.

## `jali`

| Before                                                            | After                                                                                                                       |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `createJali({ linkMode: "peek" })`                                | `createJali({ allow: { open: false } })`, set from the person's role; or a kind's `allow`, or `when` with `action: "open"`  |
| `createJali({ linkMode: "open" })`                                | nothing: `open` is allowed by default                                                                                       |
| `jali.page.setLinkMode(mode)`                                     | none: what a person may do is the host's decision, made when it creates the instance (make the instance again to change it) |
| `jali.get().linkMode`, `LinkMode`                                 | your app's own record of the person's role                                                                                  |
| `definePage({ viewers })`                                         | removed: name your roles in your own UI                                                                                     |
| ⌘K `page.as_limited`, `page.as_full`; Settings' "Viewing as"      | removed                                                                                                                     |
| `"not-allowed"` from `page.setMode("split")` for a limited viewer | Split view is anyone's; `"not-allowed"` comes only from `allow`                                                             |
| `JaliInput`'s `"agent"`                                           | removed: an agent acting through your code arrives as `"code"`                                                              |
| the `peek` param in layout and page links                         | removed: a reload closes the peek; an older link's `peek=` is ignored and removed at the next write                         |

## Messages

| Before                                                                           | After                                                                                              |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `announcements.permission`, `announcements.singleOnly`, `announcements.peekOnly` | removed; a link from a pane without `open` says `announcements.peek` ("Peek: … · Escape to close") |
| `commands.viewAsLimited`, `commands.viewAsFull`                                  | removed                                                                                            |
| `page.viewerFull`, `page.viewerLimited`, `page.splitTipLimited`                  | removed                                                                                            |
| `settings.viewingAs`, `settings.viewerFull`, `settings.viewerLimited`            | removed                                                                                            |
| `announcements.notAllowed(action, pane)`                                         | also takes `"open"`: "Panes can't be opened from … here"                                           |

## `jali/adapter`

| Before                     | After                                                          |
| -------------------------- | -------------------------------------------------------------- |
| `encodePeek`, `decodePeek` | `encodeRef`, `decodeRef` (the same text, for a page's `open=`) |
| `linkView`                 | removed: a writer gets the view without the peek               |
| `viewerLabel`              | removed                                                        |
| `withInput`                | removed (internal)                                             |
| `PageEngine.setLinkMode`   | removed                                                        |

## Behaviour

| Before                                                                            | After                                                                                   |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| opening, moving or closing the peek replaced the history entry                    | the address doesn't change                                                              |
| a shared link reopened the sender's peek                                          | it opens without one                                                                    |
| a limited viewer's link with opened panes opened in Single view without them      | a link opens its panes for everyone; `allow.open` governs links followed from a pane    |
| `openBeside` from any pane could open a pane                                      | where `allow` turns `open` off for the source, it peeks and returns what `peek` returns |
| `split`, `newTab`, `addTab`, the peek's Open beside were never refused by `allow` | `"not-allowed"` where `open` is off for their source                                    |

# Migrating to the stabilisation cuts (23 Nov 2026, step 1a)

Names and behaviours that go. Each row says what to use instead. The examples used none of them, except that `examples/own-icons` dropped its `openFull` icon.

## `jali`

| Before                                                                                                                    | After                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `jali/agent` (`createAgent`, `AGENT_ACTIONS` and the `Agent*` types)                                                      | write two tools of your own over `jali.model()` and `jali.actions` ([Let an agent arrange panes](/guides/agents)); `input: "code"` on events |
| `activeItemPort(jali, pane, mapping)`, `ActiveItemPort`, `ActiveItemAction`, `ActiveItemWriteResult`, `ActiveItemMapping` | `select(ref)` reports a list's current item; `peek(ref)` shows it in the sheet                                                               |
| `linkSearch(link, options)`, `JaliLink`, `PageLink`, `LayoutLink`, `LinkSearchOptions`                                    | none for now: copy the address with `copyLink(jali)` or `jali.href`; real links (`<PaneLink>`) are the next feature                          |
| `commandsOf(jali)`                                                                                                        | `listCommands(jali)` for what a person can run now; `commandDefsOf` in `jali/adapter` for the whole table                                    |
| `formatKeys(seq, platform, words)`                                                                                        | `jali.keymap.format(seq)`, or `keyHint("Mod+K", platform, words)` for a binding string                                                       |
| `DEFAULT_KEYMAP`                                                                                                          | `jali.keymap.sequences(id)` for an instance's bindings; the table is in `jali/adapter`                                                       |
| `GAP`                                                                                                                     | `jali.env.spacing.gap` (6 by default); `jali/adapter` still exports `GAP`                                                                    |
| `toLayout(input)`                                                                                                         | everything that takes a layout takes a builder's result; `jali/adapter` still exports `toLayout`                                             |
| `browserLocation()`, `browserStorage(prefix)`                                                                             | the defaults of `url` and `storage` (`storage: "prefix"` is the same as `browserStorage("prefix")`); `jali/adapter` still exports them       |
| `StoragePort.subscribe`                                                                                                   | removed: a port has `get`, `set` and an optional `remove`                                                                                    |
| `createJali({ inset })`                                                                                                   | removed: the inset is the gap (`createJali({ gap })`); `--jali-inset` equals `--jali-gap`                                                    |
| `createJali({ onUnstable })`                                                                                              | removed: development still reports it through `console.error` (`Layout stability: "<op>" …`)                                                 |

## `jali/react`

| Before                                  | After                                                                                               |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `useActiveItemPort(mapping)`            | `select(ref)` and `peek(ref)` from the pane                                                         |
| `useJaliCommands()`                     | `listCommands(jali)`, read again in an effect on `jali.subscribe` (see the Commands and keys guide) |
| `useJaliIcons()`                        | none: draw your own chrome with your own icons                                                      |
| `shallow`                               | an equality function of your own (`useJaliState(select, isEqual)`)                                  |
| `CuratedPage`                           | `<JaliView />` draws the page                                                                       |
| the icon name `openFull` in `JaliIcons` | removed with the button; delete it from a complete icon map                                         |

## Other entries

| Before                        | After                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `jali/icons` (`defaultIcons`) | removed: give `<JaliRoot icons>` the icons you want; a part of the set is enough      |
| `jali/testing`: `pressKeys`   | dispatch `keydown` events on the document (`fireEvent.keyDown`, `userEvent.keyboard`) |

## Behaviour

| Before                                                                  | After                                                                                                                |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| the peek sheet had **Open full**; `peek.open_full` was in ⌘K            | removed with `jali.actions.openPeekFull`; **Open beside** keeps the peeked object                                    |
| a draft typed in one tab appeared in another tab showing the same pane  | not while it runs: a tab reads what others saved when it starts. Writes still merge and the last write wins per pane |
| a pane closed for good kept its record if another tab had written since | deleted while the stored record is still for the same object; a record for another object stays                      |
| the `jali-inset` could differ from the gap                              | always equal                                                                                                         |

# Migrating to the React architecture pass (23 Nov 2026)

Apps change nothing: `jali`, `jali/react` and the features keep every name. What changes is in `jali/adapter`, for people writing an adapter, and a few behaviours. Data Studio uses none of the names below (checked by search over its whole repo, 23 Nov 2026).

| Before                                                                                                             | After                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jali/adapter`: `restoreWide`, `snapshotWide`, `WideSnapshot`; the adapter froze and restored the wide arrangement | removed: one pane at a time is the core's. Report what you measure with `store.measure({ area, dir, hinge })`                                                                   |
| `<JaliRoot jali>` given another instance kept Jali's parts mounted                                                 | they mount again (their state starts over); your own children around `<JaliView>` stay mounted                                                                                  |
| a rename save that settled after another pane's field opened closed that field                                     | it ends only its own field; the adapter step is `endRename(pane)`                                                                                                               |
| a key bound to `palette.toggle` without `palette()` set the palette open                                           | it opens nothing (`dialogs.openPalette` is refused as `"unavailable"`)                                                                                                          |
| `Model.shelf: ShelfEntry[]`                                                                                        | `TuckedEntry[]` (the shelf never held folded panes); the shelf's folded chip and `.jali-shelf-chip.is-folded` styles go                                                         |
| `frames`, `currentPane`, `defaultStackShare` took a `Model`                                                        | they take `ModelGeometry` (the model without titles); a `Model` still fits                                                                                                      |
| `JaliDom` knew the root and the dialog layer                                                                       | also surfaces: `addSurface`, `isOwn`, `contains`, `eachSurface` (an adapter with its own `JaliDom` adds them)                                                                   |
| new in `jali/adapter`                                                                                              | `JaliStore.measure`, `Measurement`, `paneMenuOf`, `appMenuOf`, `PaneMenuId`, `PaneMenuItem`, `topDialog`, `DialogName`, `ModelGeometry`, `TuckedEntry`; the `closeChooser` step |

# Migrating to the core review fixes (23 Nov 2026)

Behaviour changes only: nothing is removed or renamed.

| Before                                                                                      | After                                                                                                    |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| an action run inside a synchronous `beforeClose` landed at once, then could be written over | it waits for the change being decided, then runs: it returns `"pending"`, and `settled` says how it went |
| unsaved work reported inside `beforeClose` was not asked about                              | it is asked about ("Discard unsaved changes?"), unless `confirmDiscard: false`                           |
| `on("toast")` heard a toast before the change's other events                                | after them: close, open, pin, focus, layout, then toasts                                                 |
| a subscriber that threw made the action throw                                               | it is reported with `console.error`; the action returns what it did                                      |
| a preset or Reset layout chosen on a curated page left the page open                        | the page closes, as `page.leave` and `setLayout` do; its undo steps go with it                           |
| `runCommand` returned true whenever a command's check passed                                | it returns the action's answer: false for a refusal or after `destroy()`                                 |
| an agent step with `args` that aren't a list ran with none                                  | refused as `"invalid"`                                                                                   |
| a change whose layout text a link couldn't read back was made                               | refused as `"blocked"` (with URL sync)                                                                   |
| `jali/adapter`: `CommandDef.run` returned `void`                                            | it may return the action's result; `JaliStore.ended()`, `UrlWriter.linkText` are new                     |

# Migrating to the core architecture pass (22 Nov 2026)

The core review's fixes change a few public contracts. None of them is used by Data Studio's `packages/workbench/src` (checked by search, 22 Nov 2026: its `identity` functions return text, and it calls neither `linkSearch` nor anything in `jali/adapter`).

## `jali`

| Before                                                                              | After                                                                                                                              |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `linkSearch(link)`, `linkSearch(link, { prefix })`                                  | `linkSearch(link, { panes })`, `linkSearch(link, { panes, prefix })`: the kinds are required, and a ref of a kind they lack throws |
| `jali.get().page.linkMode`                                                          | `jali.get().linkMode` (kept while no page is open)                                                                                 |
| `jali.get().activity[id]` is `"idle"` once the last component reporting it unmounts | no entry: a pane nothing reports an activity for is idle                                                                           |
| `identity: (params) => unknown`                                                     | `identity: (params) => Identity \| undefined` (any JSON value); one JSON can't write falls back to the params                      |
| a Standard Schema may give back any value                                           | its output must still be params (text, numbers, flags); anything else is a problem of that param                                   |
| `jali.actions.split(pane)` on a curated page split it                               | refused as `"unavailable"`, as the tab menu already showed                                                                         |
| an argument of the wrong type reached the step                                      | refused as `"invalid"` before anything happens                                                                                     |
| a multi-step action could land part way                                             | all or nothing: a refusal or a question puts back what came before it                                                              |

## `jali/adapter`

| Before                                                                                          | After                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `partOf<T>(env, name)`                                                                          | `partsReader<YourParts>()` gives a typed reader for the parts your adapter gave its features; the core's own services are read with `serviceOf(env, "popOutWindow")` |
| Pop out's window in `Feature.parts.popOutWindow`                                                | `Feature.services.popOutWindow`                                                                                                                                      |
| `shortcutLabel(store, id)`                                                                      | `store.keymap.label(id)`                                                                                                                                             |
| `layout.tree.parentOf`                                                                          | `layout.tree.parent`                                                                                                                                                 |
| `ApplyIO` without `restore`                                                                     | `ApplyIO.restore(state)`: puts back a state the commit read                                                                                                          |
| `PageEngine.goToRole`, `investigation`, `placeAfterArrangement`, `settleRoles`, `withoutOpened` | `PageEngine.opening`, `leaving`, `prefsToSave` (the rest is the page's own)                                                                                          |
| `PageState.linkMode`                                                                            | `UiState.linkMode`                                                                                                                                                   |
|                                                                                                 | New: `each(...)`, `isChange`, `serviceOf`, `partsReader`, `store.gesture(cancel)`                                                                                    |

# Migrating to the API of phase 3c

Phase 3c is the last naming pass before 1.0. No behaviour changes: names, words and exports do. The rules it applies: "workspace" is in no name or word ("the instance" is what `createJali` returns, "the layout" is what a person sees); "Single view" and "Split view" are a curated page's modes only; a phone shows "one pane at a time". Phase 3b's note follows; read it first if you are coming from before 3b.

## For Data Studio

None of the names below is in Data Studio's `packages/workbench/src` (checked by search, 22 Nov 2026), so it needs no code change. A person using it hears the new phone words ("One pane at a time: …") under 600px wide.

## Names

| Before                                                 | After                                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `WorkspaceAllow` (the type of `createJali({ allow })`) | `Allow`                                                                       |
| `JaliModel.single`                                     | `JaliModel.onePane`                                                           |
| `<Activity a={…} />`                                   | `<Activity activity={…} />`                                                   |
| `AgentSnapshot.workspace`                              | `AgentSnapshot.layout`                                                        |
| `AgentSnapshot.workspace.view`: `"single"`, `"split"`  | `AgentSnapshot.layout.view`: `"one-at-a-time"`, `"side-by-side"`              |
| `AgentKind.minWidth`, `AgentKind.comfortableWidth`     | `AgentKind.width: { min, comfortable? }`, as `definePane({ width })` takes it |

## Words (`createJali({ messages })`)

| Before                                                                                         | After                                                                                    |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `messages.workspace` (the panes' region, the switcher, the dividers)                           | `messages.panes`                                                                         |
| `announcements.singleOn`: "Single view: one pane at a time. Use the pane switcher at the top." | `announcements.onePaneOn`: "One pane at a time: choose one from the switcher at the top" |
| `announcements.singleOff`: "Single view ended: full layout restored"                           | `announcements.onePaneOff`: "Panes side by side again: layout restored"                  |
| `announcements.notInvestigating`                                                               | `announcements.nothingOpened` (same words)                                               |
| `page.investigation`: "Investigation" (the page bar's group)                                   | `page.openedLabel`: "Opened panes"                                                       |
| `page.investigating`: "Investigating · **N** opened"                                           | `page.openedCount`: "**N** opened panes"                                                 |

A curated page says "Single view" in full where it said "Single" or "Single only": `announcements.modeSingle`, `permission`, `singleOnly`, `singleNoLayout`; `commands.viewAsLimited`; `page.splitTipLimited`; `settings.viewerLimited`. The keys are the same.

## Styling (the parts contract)

| Before                                                         | After                                                 |
| -------------------------------------------------------------- | ----------------------------------------------------- |
| `.jali-workspace` (`parts.workspace`, in the "Workspace" area) | `.jali-layout` (`parts.layout`, in the "Layout" area) |
| `.jali-workspace[data-single]`                                 | `.jali-layout[data-one-pane]`                         |

Jali's own classes, which were never public, follow: `.jali-layout-inner`, `.is-one-pane`, and a pane's full-bleed `.is-bare` (was `.is-single`).

## Exported types

`row`, `column`, `tabs` and `pane` returned types an app couldn't import. These are now exported:

- from `jali`: `Draft`, `PaneDraft`, `SplitDraft`, `TabsDraft`, `StackPair` and `Hinge` (`JaliModel.stacked`), `CloseReason` (`CloseRequest.reason`), `Done` (the success side of `ActionResult`), `Spacing` (`Env.spacing`);
- from `jali/react`: `PaneKindDef` (inside `Pane`).

`pnpm pack-check` now fails when a public signature names a type no app entry exports (`tooling/public-types.mjs`).

## Development warnings

| Given                                                              | Warning                                                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `createJali({ messages: { workspace } })`                          | `Jali: createJali has no option "messages.workspace": moved to messages.panes`                    |
| `messages.announcements.singleOn`, `singleOff`, `notInvestigating` | `… "messages.announcements.singleOn": moved to messages.announcements.onePaneOn` (and the others) |
| `messages.page.investigation`, `investigating`                     | `… "messages.page.investigation": moved to messages.page.openedLabel` (and `openedCount`)         |
| `<Activity a>`                                                     | `Jali: Activity has no prop "a": a is activity (<Activity activity={…} />)`                       |
| Two instances named alike                                          | `Jali: two instances on this page are both named "…"` (was "two workspaces")                      |

The renamed types, model fields and agent fields have nothing to warn from: TypeScript names each.

## Docs

The guide "Two instances on one page" is at `/guides/two-instances` (was `/guides/two-workspaces`).

---

# Migrating to the API of phase 3b

What phase 3b of the API review (docs/API-REVIEW.md, sections 1, 2 and 4, and Pop out) changes for an app, old to new. Phase 3a's note follows below; read it first if you are coming from before 3a.

Three things change:

1. **One package, `jali`, with subpaths.** Every import moves. `@jali/core` and `@jali/react` stay in the repo as private workspace packages (so links to them keep working), but they are no longer what an app installs.
2. **Features are opt-in.** The address, ⌘K, Settings, the chooser, rename, Pop out and `data-pressed` are values you pass in `createJali({ features })`, each from its own entry, so an app ships only what it uses. `defaultFeatures()` is today's set in one line.
3. **`params` take a Standard Schema** of the whole object, beside Jali's constructors.

Nothing changes for a person using an app that passes `defaultFeatures()`, except: **Rename pane** is listed in ⌘K only where renaming is on (it was listed, greyed out, everywhere), and Pop out keeps a pane's state when it moves (it remounted before).

## For Data Studio

Data Studio's code in `packages/workbench/src/platform` uses 45 of Jali's names: 16 imports, 19 `createJali` options and 10 members of the instance. Every import moves; three options become features; the rest is unchanged.

**Imports** (5 files and `jali.css`):

```ts
// jali/document-jali.ts
import {
  createJali,
  keyHint,
  listCommands,
  type Jali,
  type KeyString,
  type ObjectRef,
  type TabMenuItem,
} from "jali";
// jali/stored-location.ts
import type { LocationPort } from "jali";
// jali/document-kinds.tsx
import {
  definePane,
  usePaneAttributes,
  useTitle,
  useUnsaved,
  type Pane,
  type PaneProps,
} from "jali/react";
// jali/jali-icons.tsx
import type { JaliIcons } from "jali/react";
// organisms/workspace-documents.tsx
import { JaliRoot } from "jali/react";
```

```css
/* jali/jali.css */
@import "jali/styles.css";
```

**Options** (`jali/document-jali.ts`): `url`, `palette: false` and `rename` become features. Data Studio lists Jali's commands in its own menu (`listCommands`), so it keeps Settings and the chooser (both are listed there: "Open settings", "Add to tabs of…") and leaves the palette out.

```ts
// Before
createJali({
  url: { location: storedLocation(layoutStorageKey(storageKey)), sizes: "link" },
  palette: false,
  rename: { can: ({ ref }) => …, run: ({ ref }, text) => … },
  // …
});

// After
import { urlSync } from "jali/url";
import { settings } from "jali/settings";
import { chooser } from "jali/chooser";
import { rename } from "jali/rename";
import { pressed } from "jali/pressed";

createJali({
  features: [
    urlSync({ location: storedLocation(layoutStorageKey(storageKey)), sizes: "link" }),
    settings(),
    chooser(),
    pressed(),
    rename({ can: ({ ref }) => …, run: ({ ref }, text) => … }),
  ],
  // …
});
```

Checked and unchanged: `id`, `name`, `panes`, `launcher`, `layout`, `storage`, `pageTheme`, `keyboard` (`scope`, `prefix`, `keymap`, `reserved`, `onInvalid`), `confirmDiscard`, `beforeClose`, `tabMenu`; `JaliRoot` with `icons` and `className`; `keyHint`, `listCommands` (and every field of `ListedCommand` it reads), and `jali.actions.startRename`, `jali.get()`, `jali.model()`, `jali.subscribe()` and `jali.on(...)`.

Until it moves, Data Studio's links (`link:<worktree>/packages/core`, `…/packages/react`, and `@jali/core/dist/index.js`) still resolve: both packages build as before, with 3b's API. Its options must change when its worktree moves to 3b, whether or not it moves to `jali` the same day.

## Imports

`jali/react` no longer repeats what is in `jali` (`optional`, `oneOf`, `appOnly`, `keyBelongsToContent`): import those from `jali`. `definePage` moved to `jali/page`. Types move with the values.

| Before                                                                                                                                                                  | After                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `@jali/core` (every name)                                                                                                                                               | `jali`                                                   |
| `@jali/core/agent` (every name)                                                                                                                                         | `jali/agent`                                             |
| `@jali/core/adapter` (every name, for a framework adapter)                                                                                                              | `jali/adapter` (may change in any minor version)         |
| `@jali/core/adapter`'s `storeOf` in an app's tests                                                                                                                      | `jali/testing` (below)                                   |
| `@jali/react`: `JaliRoot`, `JaliView`, `definePane`, the hooks, `Shelf`, `PageBar`, `CuratedPage`, `KindIcon`, `Activity`, `IconButton`, `useJaliIcons` and their types | `jali/react`                                             |
| `@jali/react`: `definePage`, `Page`, `PageView`                                                                                                                         | `jali/page`                                              |
| `@jali/react`: `optional`, `oneOf`, `appOnly`, `keyBelongsToContent`                                                                                                    | `jali`                                                   |
| `@jali/react`: `unstable_popOut`, `unstable_bringBack`, `unstable_canPopOut`                                                                                            | `popOut()` from `jali/pop-out` (a feature; below)        |
| `@jali/react/icons`                                                                                                                                                     | `jali/icons`                                             |
| `@jali/react/styles.css`, `theme.css`, `tailwind.css`                                                                                                                   | `jali/styles.css`, `jali/theme.css`, `jali/tailwind.css` |
| `declare module "@jali/core" { interface Register … }`                                                                                                                  | `declare module "jali" { interface Register … }`         |
| `npm install @jali/core @jali/react`                                                                                                                                    | `npm install jali` (React 18.2+ is an optional peer)     |
| `node_modules/@jali/core/docs/`                                                                                                                                         | `node_modules/jali/docs/`                                |

## Features (`createJali({ features })`)

A feature is a value from its own entry. Give one again later in the list and it takes the earlier one's place, so `[...defaultFeatures(), urlSync({ location })]` keeps the defaults with the address in a router's hands.

| Before                                               | After                                                                                                                |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| (everything on by default)                           | `features: defaultFeatures()` from `jali/features`: `urlSync()`, `palette()`, `settings()`, `chooser()`, `pressed()` |
| `url: true` (the default in a browser)               | `urlSync()` from `jali/url`                                                                                          |
| `url: { location, prefix, sizes }`                   | `urlSync({ location, prefix, sizes })`                                                                               |
| `url: false`                                         | leave `urlSync()` out                                                                                                |
| `url: writer` (a `UrlWriter` of your own)            | `url: writer`, unchanged                                                                                             |
| `palette: true` (the default)                        | `palette()` from `jali/palette`                                                                                      |
| `palette: false`                                     | leave `palette()` out                                                                                                |
| `<JaliRoot settings={false}>`                        | leave `settings()` (from `jali/settings`) out; `settingsExtra` stays a prop                                          |
| the chooser and `jali.dialogs.choose` (always there) | `chooser()` from `jali/chooser`                                                                                      |
| `rename: { can, run }`                               | `rename({ can, run })` from `jali/rename`                                                                            |
| `allow: { popOut: true }`                            | `popOut()` from `jali/pop-out`; `allow: { popOut: false }` still turns it off                                        |
| `data-pressed` on Jali's controls (always)           | `pressed()` from `jali/pressed`                                                                                      |

Without its feature: `jali.dialogs.openPalette()`, `openSettings()` and `choose()` are refused as `"unavailable"`; "Open settings", "Add to tabs of…", "Rename pane" and "Pop out pane" are not in `listCommands`; the palette's key is the app's unless `keyboard.keymap` binds `"palette.toggle"` (as with `palette: false` before).

What stays without any feature: the layout, fitting, actions, focus, undo, follow, the keyboard, tabs and their menus, the shelf, peek, phones (Single and stacked view), rows that scroll, full screen, the curated page (`jali/page`), and the words of all of it.

## Pop out

| Before                                                     | After                                                                                        |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `allow: { popOut: true }` and `unstable_popOut(jali, id)`  | `features: [popOut()]`; the header button, the menus and "Pop out pane" in ⌘K do it          |
| `unstable_bringBack()`                                     | Bring back in the pane's place, or closing the window                                        |
| `unstable_canPopOut()`                                     | (internal) the button and command show only where the browser can                            |
| one window for the whole page (module state)               | one window per workspace, owned by it; closed on unmount, `destroy()` and a store swap       |
| the content remounted in the window (its `useState` reset) | the content's own element moves into the window: its state, subscriptions and DOM survive    |
| Jali's keys didn't reach the window                        | they do, whatever `keyboard.scope`                                                           |
| theme and tokens copied once, from `<html>`                | the workspace's theme, tokens and direction kept in step; `[data-jali]` on the window's root |
| a refused request rejected (unhandled)                     | it resolves `false`, and nothing changes                                                     |
| `DomPort.popOut` (`PopOutPort`, adapters)                  | the feature's window (`PopOutWindow`, `popOutFeature` in `jali/adapter`)                     |

## Params (`definePane({ params })`)

Jali's constructors are unchanged. A Standard Schema of the whole object also works, from any library that implements Standard Schema v1 (Zod, Valibot, ArkType, Effect Schema); Jali depends on none of them:

```ts
import * as v from "valibot";
definePane("order", { params: v.object({ id: v.number(), tab: v.optional(v.string()) }), … });
// usePane(order).params is { id: number; tab?: string }
```

The schema decides what is valid and what the pane gets; Jali's codec still writes the link (a number comes back a number). A value the schema refuses is a `ParamProblem`, as before, keyed by the issue's first path segment. A schema must validate synchronously. A value a hand-written link carries as text reaches the schema as text (use your library's coercion, such as `z.coerce.number()`). `appOnly` and `link: false` are Jali's: declare params one by one with Jali's constructors to use them.

## Tests (`jali/testing`)

An app's tests no longer need `jali/adapter`:

| Before                                                                                                           | After                                                             |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `createJali({ …, url: { location: memoryLocation(search) }, storage: memoryStorage(), size, moveFocus: false })` | `createTestJali({ …, search, size })` → `{ jali, location }`      |
| the same options passed to the app's own `createMyJali(services, options)`                                       | `const { options, location } = testJaliOptions({ search, size })` |
| `storeOf(jali).actions.setUnsaved(pane, what)`                                                                   | `reportUnsaved(jali, pane, what)`                                 |
| `storeOf(jali).actions.setPaneState(pane, key, value)`                                                           | `reportPaneState(jali, pane, key, value)`                         |
| `paneStateFor(store.get(), store.env.kinds, pane, ref)`                                                          | `paneStateOf(jali, pane)`                                         |
| `storeOf(jali).get().confirm?.panes`                                                                             | `discardQuestion(jali)?.panes`                                    |
| `storeOf(jali).actions.discardAndContinue()` / `keepEditing()`                                                   | `answerDiscard(jali, "discard")` / `answerDiscard(jali, "keep")`  |
| `storeOf(jali).get().chooser` (`kind: "choose"`, `.request`)                                                     | `chooserRequest(jali)`                                            |
| `storeOf(jali).get().announcement.text`                                                                          | `lastAnnouncement(jali)`                                          |
| `keydown` events built by hand                                                                                   | `pressKeys("Mod+K Mod+W", { target })`                            |

An app whose function makes its workspace merges its features before the test's: `features: [...defaultFeatures(), ...(options.features ?? [])]`.

## Options Jali doesn't know (development)

In development, `createJali`, `definePane` and `definePage` warn once for each option they don't know, so an options object built at run time can't silently fall back to defaults. A production build drops the check. The warnings for options that moved:

| Option given                                                  | Warning                                                                                                                    |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `createJali({ keys })`                                        | `keys moved to keyboard.scope ("page", or "local" for "scoped")`                                                           |
| `createJali({ keymap })`                                      | `keymap moved to keyboard.keymap`                                                                                          |
| `createJali({ keyPrefix })`                                   | `keyPrefix moved to keyboard.prefix`                                                                                       |
| `createJali({ reservedKeys })`                                | `reservedKeys moved to keyboard.reserved`                                                                                  |
| `createJali({ keymapOptions })`                               | `keymapOptions moved to keyboard (keyboard.platform, keyboard.onInvalid, keyboard.words)`                                  |
| `createJali({ palette })`                                     | `palette is a feature: features: [palette()] from "jali/palette" (leave it out for palette: false)`                        |
| `createJali({ rename })`                                      | `rename is a feature: features: [rename({ can, run })] from "jali/rename"`                                                 |
| `createJali({ url })`, not a writer                           | `url is a feature: features: [urlSync({ location, prefix, sizes })] from "jali/url" (url takes only a writer of your own)` |
| `definePane({ minWidth })`, `maxWidth`, `comfortableWidth`    | `minWidth moved to width: { min }` (and `{ max }`, `{ comfortable }`)                                                      |
| `definePane({ minHeight })`, `maxHeight`, `comfortableHeight` | `minHeight moved to height: { min }` (and `{ max }`, `{ comfortable }`)                                                    |

Any other unknown option: `Jali: createJali has no option "colour", and ignores it` (or `definePane`, `definePage`). Each is prefixed `Jali: <function> has no option "<name>": `.

## For adapters (`jali/adapter`)

| Before                                                                 | After                                                                                                                                                                                        |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JaliConfig.palette`                                                   | `JaliConfig.features` (`env.palette` is still there: whether the palette feature is)                                                                                                         |
| `JaliConfig.url` made from `true` / options                            | the `urlSync` feature's `address(storage)`; `JaliConfig.url` is the writer in use                                                                                                            |
| `boot(store, url)`, `startUi(store, url, options)`                     | `boot(store)`, `startUi(store, options)`; a feature's `boot` and `start` run inside them                                                                                                     |
| `DomPort.popOut`, `PopOutPort`, `CommandDef.check`'s store for Pop out | `popOutFeature(window: PopOutWindow, parts)`; `partOf(env, "popOutWindow")`                                                                                                                  |
| (none)                                                                 | `Feature`, `featureOf`, `partOf`, `paletteFeature`, `settingsFeature`, `chooserFeature`, `renameFeature`, `popOutFeature`, `urlSync`, each feature's English (`paletteEn`, …), `warnUnknown` |
| `trackInput()` counted for one document                                | counted per document (a floating window's is its own)                                                                                                                                        |

---

# Migrating to the API of phase 3a

What phase 3a of the API review (docs/API-REVIEW.md, sections 3, 5 to 10) changes for an app, old to new. The packages keep their names (`@jali/core`, `@jali/react`) in this phase; phase 3b moves them to one `jali` package with subpaths and gets a migration note of its own.

Nothing here changes what a person sees, except one line: on a curated page, the command that leaves the page reads "Open <name>" when the app gives `createJali({ name })`, and "Leave <page>" when it doesn't (it was "Open Workspace").

## For Data Studio

Data Studio's code in `packages/workbench/src/platform` uses 45 of Jali's names: 16 imports, 19 `createJali` options and 10 members of the instance. All but five options are unchanged. The one edit, in `jali/document-jali.ts`:

```ts
// Before
createJali({
  keys: "scoped",
  keyPrefix: "Mod+J",
  keymap: JALI_KEYMAP,
  reservedKeys,
  keymapOptions: { onInvalid: () => {} },
  // …
});

// After
createJali({
  keyboard: {
    scope: "local",
    prefix: "Mod+J",
    keymap: JALI_KEYMAP,
    reserved: reservedKeys,
    onInvalid: () => {},
  },
  // …
});
```

Checked and unchanged: `createJali`, `keyHint`, `listCommands` (and every field of `ListedCommand` it reads), `Jali`, `KeyString`, `LocationPort`, `ObjectRef`, `TabMenuItem`, `JaliRoot` (with `icons` and `className`), `JaliIcons`, `definePane`, `Pane`, `PaneProps`, `usePaneAttributes`, `useTitle`, `useUnsaved`; the options `id`, `name`, `panes`, `launcher`, `layout`, `url` (`location`, `sizes`), `storage`, `pageTheme`, `palette`, `confirmDiscard`, `beforeClose`, `rename`, `tabMenu`; and `jali.actions.openHere`, `addTab`, `remove`, `setPinned`, `focus`, `startRename`, `jali.get()`, `jali.model()`, `jali.subscribe()` and `jali.on("close" | "focus" | "pin")`.

Two things it may notice without changing code:

- `createJali` now returns a typed workspace (`Jali<RefOf<kinds>, undefined>`). It still assigns to a plain `Jali`, so `DocumentJali.jali: Jali` compiles as it is.
- `jali.get()`, `jali.model()` and events are typed read-only. Data Studio only reads them.

## Options (`createJali`)

| Before                                          | After                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| `keys: "page"`                                  | `keyboard: { scope: "page" }` (default)                                               |
| `keys: "scoped"`                                | `keyboard: { scope: "local" }`                                                        |
| `keymap: {…}`                                   | `keyboard: { keymap: {…} }`                                                           |
| `keyPrefix: "Mod+J"`                            | `keyboard: { prefix: "Mod+J" }`                                                       |
| `reservedKeys: [...]`                           | `keyboard: { reserved: [...] }`                                                       |
| `keymapOptions: { platform, onInvalid, words }` | `keyboard: { platform, onInvalid, words }`                                            |
| `name` defaulted to `"Workspace"`               | `name` has no default (see above)                                                     |
| (none)                                          | `linkMode: "open" \| "peek"`: what following a link on the curated page does at first |

`palette: false` stays where it was (phase 3b makes the palette an opt-in feature).

## Actions

`jali.actions` keeps the actions on panes and layouts. The curated page's actions move to `jali.page`, which is there (and typed) only when `createJali({ page })` was given one, and the dialogs' to `jali.dialogs`.

| Before                                            | After                                             |
| ------------------------------------------------- | ------------------------------------------------- |
| `jali.actions.openPage({ item, tab })`            | `jali.page.open({ item, tab })`                   |
| `jali.actions.leavePage()`                        | `jali.page.leave()`                               |
| `jali.actions.setMode(mode)`                      | `jali.page.setMode(mode)`                         |
| `jali.actions.openTab(view)`                      | `jali.page.showView(view)`                        |
| `jali.actions.activate(item)`                     | `jali.page.showItem(item)`                        |
| `jali.actions.backToPage()`                       | `jali.page.back()`                                |
| `jali.actions.resetPage()`                        | `jali.page.reset()`                               |
| `jali.actions.setCanInvestigate(true)`            | `jali.page.setLinkMode("open")`                   |
| `jali.actions.setCanInvestigate(false)`           | `jali.page.setLinkMode("peek")`                   |
| `jali.actions.choose(options)`                    | `jali.dialogs.choose(options)`                    |
| `jali.actions.openPalette()` / `closePalette()`   | `jali.dialogs.openPalette()` / `closePalette()`   |
| `jali.actions.openSettings()` / `closeSettings()` | `jali.dialogs.openSettings()` / `closeSettings()` |

In a component, the same through the hook: `useJali().page?.showView("summary")`. Without a registered workspace, `page` is typed `JaliPage | undefined`, so `?.` reads it.

The `layout` event's `action` names a page action with its group: `"page.showView"`, `"page.open"` (it was `"openTab"`, `"openPage"`).

## State

| Before                                                       | After                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `jali.get().page.canInvestigate` (true)                      | `jali.get().page.linkMode === "open"`                                     |
| `jali.get().page.canInvestigate` (false)                     | `jali.get().page.linkMode === "peek"`                                     |
| `JaliState`, `getLayout()`, `model()`, events: mutable types | read-only types (`DeepReadonly`); they were frozen in development already |

A read-only layout goes back into `setLayout`, `createJali({ layout })` and a preset's `saved` as it is. To edit one, copy it: `layout.tree.clone(jali.getLayout())`. A record of saved layouts is typed `Record<string, DeepReadonly<Layout>>`.

## Events

| Before                                                 | After                                                    |
| ------------------------------------------------------ | -------------------------------------------------------- |
| `jali.onToast((t) => show(t))`                         | `jali.on("toast", (t) => show(t))`                       |
| `useEffect(() => jali.on("open", f), [jali])` in React | `useJaliEvent("open", f)` (latest `f`, stops on unmount) |
| `useEffect(() => jali.onToast(f), [jali])`             | `useJaliEvent("toast", f)`                               |

A toast event carries the toast's fields (`title`, `description`, `undo`, `error`) and `input`, as other events do. Toasts sent before anyone listens are still kept until someone does.

## React

| Before                                                                                                            | After                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useTheme()`                                                                                                      | `useJaliTheme()`                                                                                                                                                             |
| `useShortcut(id)`                                                                                                 | `useJaliShortcut(id)`                                                                                                                                                        |
| `usePane<{ id: number }>()`                                                                                       | `usePane(order)`: params typed from the kind, no cast; `usePane()` for plain params                                                                                          |
| `keyBelongsToContent` from `@jali/react`                                                                          | still there, and now from `@jali/core` too                                                                                                                                   |
| A page's `Rail` got `activate(item)`                                                                              | `Rail` gets `showItem(item)`                                                                                                                                                 |
| `<JaliProvider jali>` and the parts `Panes`, `Palette`, `SettingsPanel`, `Chooser`, `ConfirmDiscard`, `Announcer` | internal. Put your own chrome inside `<JaliRoot>` around `<JaliView />`; the root renders the dialogs, the live region and the full-screen layer for every way of using Jali |

```tsx
// Before: composing your own root
<JaliProvider jali={jali}>
  <Panes />
  <Shelf />
  <Palette />
  <SettingsPanel />
  <Chooser />
  <ConfirmDiscard />
  <Announcer />
</JaliProvider>

// After
<JaliRoot jali={jali}>
  <JaliView />
  <Shelf />
</JaliRoot>
```

`Shelf`, `PageBar`, `CuratedPage`, `KindIcon`, `IconButton` and `Activity` stay.

## Types

New, and what they replace:

| Before                                                             | After                                                                                                                                                     |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `definePane("note", …)` returned `ObjectRef`s                      | it returns `Ref<"note", { id: number }>` refs (still `ObjectRef`s)                                                                                        |
| `createJali(…): Jali`                                              | `createJali(…): Jali<RefOf<kinds>, PageOf<page>>`                                                                                                         |
| `JaliActions`, `JaliEvents`, `JaliModel`, `JaliState`, `Selection` | the same names, with a ref type parameter `R` that defaults to `ObjectRef`                                                                                |
| (none)                                                             | `Register`: `declare module "@jali/core" { interface Register { jali: typeof jali } }` types `useJali`, `useJaliState`, `useJaliModel` and `useJaliEvent` |
| (none)                                                             | `JaliPage`, `JaliDialogs`, `LinkMode`, `KeyboardOptions`, `DeepReadonly`, `PaneOf`, `RefOf`, `RefsOf`, `PageOf`, `AnyJali`, `RegisteredJali`, `JaliEvent` |
| `OpenPageOptions`                                                  | `OpenPageOptions<I>`, with the page's item type                                                                                                           |

A function that takes any workspace takes `AnyJali`. The hooks also take the workspace type explicitly when nothing is registered: `useJali<typeof jali>()`.

## Removed

| Removed                                                             | Instead                                                                                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `definePage` from `@jali/core`                                      | `definePage` from `@jali/react` (core's renders nothing in React); adapters: `definePageEngine` from `@jali/core/adapter` |
| `layout.tree.parentOf`                                              | `layout.tree.parent`                                                                                                      |
| `layout.tree.replace`                                               | `layout.tree.map(root, (n) => (n.id === id ? next : n))`                                                                  |
| `layout.tree.balance`, `layout.tree.remove`, `layout.tree.activate` | the layout operations (`layout.close`, `layout.setActiveTab`), which return a new layout                                  |
| `isMac` (`@jali/core/adapter`)                                      | `jali.keymap.platform`, or `detectPlatform()`                                                                             |
| `setPopOutPort` (`@jali/core/adapter`)                              | the adapter's `DomPort.popOut`                                                                                            |
| `jali.onToast`                                                      | `jali.on("toast")`                                                                                                        |

## For adapters (`@jali/core/adapter`)

| Before                                                                                                                     | After                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `UiStore`, `createUiStore(deps)`, `UiStoreDeps`                                                                            | `JaliStore`, `createJaliStore(config)`, `JaliConfig` (`resolveOptions(options)` makes one from `JaliOptions`)          |
| `ACTIONS`, `bindActions`, `pageStep`, `publicActions`                                                                      | `STEPS`, `stepOf`, and `store.run(name, ...args)`                                                                      |
| `store.actions.x(...)` returned the pane id or `undefined`                                                                 | it returns the `ActionResult` (`.pane` is the id)                                                                      |
| `store.actions.openPage(o)`, `setMode`, `openTab`, …                                                                       | `store.run("page.open", o)`, `store.run("page.setMode", m)`, …; an arrival from a link is `store.run("arrivePage", o)` |
| `store.actions.openTabBeside(view)`                                                                                        | `store.actions.showViewBeside(view)`                                                                                   |
| `store.actions.peek(ref, source)`, `peek(null)`                                                                            | `store.actions.peek(source, ref)`, `closePeek()`                                                                       |
| `store.actions.split(direction, pane)`                                                                                     | `store.actions.split(pane, direction)`                                                                                 |
| `store.actions.focus(id)` (focus only)                                                                                     | `store.actions.focus(id)`: focus and show, as `jali.actions.focus`                                                     |
| `store.onToast`                                                                                                            | `store.on("toast")`                                                                                                    |
| `deps.keys`, `deps.keymap`, `deps.keymapOptions`                                                                           | `config.keyboard`                                                                                                      |
| `PageEngine.openPage`, `leavePage`, `openTab`, `openTabBeside`, `activate`, `backToPage`, `resetPage`, `setCanInvestigate` | `open`, `leave`, `showView`, `showViewBeside`, `showItem`, `back`, `reset`, `setLinkMode`                              |
| the internal model type `JaliModel`                                                                                        | `Model` (`JaliModel<R>` is the app's read-only view)                                                                   |
| `createAgent` actions `openPage`, `leavePage`, `setMode`, `openTab`, `activate`                                            | `page.open`, `page.leave`, `page.setMode`, `page.showView`, `page.showItem`                                            |
