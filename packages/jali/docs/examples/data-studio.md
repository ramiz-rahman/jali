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
