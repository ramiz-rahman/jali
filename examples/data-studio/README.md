# Data Studio: a Jali example

A database browser where the person builds the layout: a catalog of tables, tables, records, related records, a table's structure, an entity diagram, SQL queries and charts of their results, each in a pane. The database is real: every orbital launch attempt since Sputnik, the 27,000 payloads they carried, and the rockets, launch sites and organisations behind them, from Jonathan McDowell's GCAT. It runs in the browser (PGlite), with no backend.

```sh
vp install                   # at the repository's root
vp dev examples/data-studio  # http://localhost:5300, or the next free port
```

## What to try

- Choose a preset in the top bar: "One table", "Launch → rocket chain", "Query + chart + inspector", or "Ten panes".
- Pick a table in Tables: the table beside it follows (`selects: "table"`).
- Move through launches with J and K: the launch beside the list follows, and the rocket beside the launch follows the launch. A record is a list of its links: the one opened from it is its selection (`select`), so a chain of panes moves as one.
- Type in a column's filter: text columns match what they contain, as you type.
- Follow relations to build a long chain (Sputnik's launch, the satellite it carried, the bureau that built it, everything else that bureau built), and watch panes fold into tabs when they don't fit.
- Edit the SQL in a query pane: the draft is pane state, an edit that has not run is unsaved work (Jali's question says so in Data Studio's words), and ⌘K has "Run query" and "Chart this result", which is also in the pane's header. The chart follows its query: the query selects each result it runs, so running it again redraws the chart.
- Write SQL that changes data (`UPDATE`, `DELETE`, …): the query is marked with a warning edge on its header, its tab and its shelf chip (`usePaneAttributes`).
- Right-click a table's tab: "Show its structure" and "Query this table" open beside it (`tabMenu`).
- Copy the link and open it in another window: the address keeps every size (`sizes: "link"`), so it reopens exactly.

## The code

- `src/workspace/`: the workspace (`index.ts`: `createJali`, with Pop out as an experimental command, a table's tab menu, Jali's question in Data Studio's words (`messages`), and a toast naming a pane that fails (`onPaneError`, `examples/shared/src/shell/report.ts`)), its pane kinds (`kinds.ts`) and its presets (`presets.ts`).
- `src/panes/kinds/`: Data Studio's own pane kinds (catalog, query, chart, structure, entity diagram, launcher), each with its stylesheet beside it. A kind is called for its ref (`chartKind({ runId })`).
- `src/ui/lib/`: `useWidth`, which the chart and the diagram draw at.
- `src/data/gcat.ts`: the database, as a dataset the shared data layer loads: GCAT's tables, filled with Postgres's `COPY` and keyed after, what a record calls the rows that point at it, and what a launch is called (its mission). `scripts/build-gcat.mjs` makes its files from GCAT's own; `src/data/gcat/README.md` says what it changes.
- The table, record and related panes, the data layer, the top bar and the kit (`openFollowing`, `useSelectionCursor`) come from [`examples/shared`](../shared), which Loan review uses too.

## The data

From GCAT, the General Catalog of Artificial Space Objects, by Jonathan C. McDowell (<https://planet4589.org/space/gcat>), under CC BY 4.0. The top bar credits it. What was changed from GCAT's files, and how to rebuild them, is in [`src/data/gcat/README.md`](src/data/gcat/README.md).

## Tests

- `src/data/gcat.test.ts`: the database as the app loads it: every table and key, and Sputnik as GCAT has it.
- `src/workspace/workspace.test.ts`: the workspace in memory (`memoryLocation`, `memoryStorage`): a reload brings back the layout and a query's draft, a table's tab menu, and the words it overrides.
- `e2e/`: Data Studio's own browser tests, on their own server: the shared quality checks on every preset in both themes (axe, a 360–2200px width sweep, nothing in the console; `examples/shared/e2e/quality.ts`), and what a link can and can't do to a query and a chart. Run them from the repository's root with `pnpm exec playwright test -c examples/data-studio`.
- Jali's own browser tests (`e2e/` at the repository's root) also run against this app and Loan review.

## Fixed panes with Lite

Open [Launch notes](http://localhost:5300/lite.html) on the dev server. This separate example uses three sample records and no database. Resize a split, switch editors, then narrow the window. The layout remembers sizes and tab choices on reload. Notes last for the session only. See [src/lite.tsx](src/lite.tsx).
