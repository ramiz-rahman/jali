# Examples

Six real apps built on Jali, each running here: a database browser, a loan review, a market terminal, an audio editor, a trip planner and a network lab.

Each one is a whole app, not a demo of one feature, and each runs here in your browser with nothing to install. Each has a page with three things it shows about Jali, every one a link that opens the app in the state that shows it. The source of every app is in [Jali's repository](https://github.com/ramiz-rahman/jali/tree/master/examples), built on the public API alone.

- [Data Studio](https://jali.ramizrahman.com/examples/data-studio): Browse every orbital launch attempt since Sputnik, following links between records or opening SQL queries in panes you arrange yourself.
- [Loan review](https://jali.ramizrahman.com/examples/loan-review): Work through a queue of US mortgage applications, each with its own page and views you can arrange side by side.
- [Markets](https://jali.ramizrahman.com/examples/markets): A trading terminal with live crypto prices from Kraken and simulated markets for other assets, arranged across several desks.
- [Studio](https://jali.ramizrahman.com/examples/studio): Edit recorded sessions with a transcript that lights up word by word and panes that follow the same playhead.
- [Trips](https://jali.ramizrahman.com/examples/trips): Plan a week in Thailand around a large map, with each day's stops in view and hotels open beside it for comparison.
- [Netrunner](https://jali.ramizrahman.com/examples/netrunner): A network lab where you can inspect your own packet captures and measure your connection, with lessons beside the tools.

## The smallest app

`examples/minimal` is the app the [Quickstart](get-started/quickstart.md) builds: one kind of pane, a note, with a button that opens the next note beside it. It is one file, `src/main.tsx`, with a few lines of CSS. Run it with `pnpm minimal` at the repository's root, then [localhost:5310](http://localhost:5310). Start there, then read [Define a pane kind](guides/pane-kinds.md) to add your own.
