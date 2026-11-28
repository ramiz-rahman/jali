# Shared: the examples' kit, and the database Data Studio and Loan review run on

Not an app. Every example imports from here; Data Studio and Loan review also run on its data layer, panes and shell.
It is the workspace package `@jali-examples/shared`: an example that uses it lists it in its `package.json` and imports
a module by its path, such as `@jali-examples/shared/data/hooks`. Each module an example imports is listed in this
package's `exports`; add one there when an example needs another, and drop one nothing imports.

For every example:

- `src/kit/`: what each example would otherwise write itself. `workspace.ts`: `followerOf`, `openFollowing` and `show`, the moves on a workspace beside Jali's actions. `useSelectionCursor.ts`: a list's cursor that is Jali's selection on it. `toasts.tsx`: Jali's toasts with Sonner (`useJaliToasts`, `notify`, `JaliToaster`, and Sonner's `toast` for a kind of toast an app keeps); Sonner is a dependency of this package alone, so every app's toasts come from one Sonner. The kit imports nothing else of this package.
- `src/store.ts`: a small external store, and what a store keeps on this device, with a version and a check when it is read back (Markets uses both; Studio the store, with its own versioned keys).
- `src/theme.ts`: ⌘K's "Switch between light and dark".
- `src/maker/`: who made this. `<Maker />` (the mark and the name, linking to the site) and `makerCommand` (⌘K "About"), also used by the docs site's footer.
- `e2e/quality.ts`: the standard's checks for each example's browser tests: an axe scan per layout and theme, a 360–2200px width sweep (nothing scrolls sideways, is off screen, cut off or covered), and a console guard that fails a test on any error or warning. A spec imports `test` and `expect` from it and calls `qualitySuite` with its layouts.

For Data Studio and Loan review:

- `src/data/`: the data layer, which owns no data: `createDataLayer(dataset)` puts an app's `Dataset` (its tables, how to fill them, how its columns read and its rows are named) in PGlite, in the browser, behind one query cache, with its React hooks (`useRows`, `useRecord`, `useRelated`, ...) and the refs the panes open (`refs.ts`). `testing.ts` is a small dataset for its own tests. Each app's dataset is its own: GCAT in Data Studio, the loan book in Loan review.
- `src/panes/`: the table, record and related panes and the grid, with their styles (`panes.css`).
- `src/ui/`: the parts the panes are made of, in tiers as every example's are (`atomic.test.ts`): `atoms/states.tsx` (loading, empty, error, gone), `molecules/` (`PaneGate`, and `Loaded`, the gate with the view it lets through), `lib/` (copying a cell's raw value, focus, J/K, a read's state).
- `src/shell/`: the app's chrome around `<JaliRoot>`: the top bar, the status line, the toasts, the stats setting, the styles and tokens, and the two modes it can be in (`mode.ts`: a layout of panes, or a curated page).
- `src/start.tsx`: `start(jali, chrome, data)`, which mounts an app on all of the above. Each app's `main.tsx` is one call to it.
