# Jali docs

Package version: 0.3.1. If you are reading a source checkout, it may include unreleased features. Check the installed package exports and types before using a new API.

Browse [common tasks](guides/tasks.md) to save layouts, protect drafts or fix problems. Start with the [Quickstart](get-started/quickstart.md) for a runnable React example. For an existing app, read [Using Jali with coding agents](get-started/coding-agents.md) and the [action signatures](reference/core/types.md).

Generated from the docs site by tooling/agent-docs.mjs.

## Get started

- [Introduction](get-started/introduction.md): Learn how Jali handles several views on one screen and when a simpler layout will do.
- [Why Jali](get-started/why-jali.md): Compare layout libraries by how they handle narrow screens, links, keyboard controls and bundle size.
- [Installation](get-started/installation.md): Add Jali to an existing React app and configure styles, TypeScript and server rendering.
- [Quickstart](get-started/quickstart.md): Build a React app that opens notes side by side and remembers the layout in a link.
- [Key concepts](get-started/key-concepts.md): Learn the words Jali uses for panes, layouts and actions.
- [Using Jali with coding agents](get-started/coding-agents.md): Give your agent a task, point it to the installed API and check the result in a browser.
- [Upgrading to 0.3](get-started/upgrading.md): Update to 0.3.1, check a custom adapter and review changes for older apps.

## Learn

- [The layout tree](learn/layout-tree.md): See how rows, columns and tabs describe a layout in JSON.
- [How a layout fits](learn/fitting.md): See which panes fold into tabs as the window narrows and when they return.
- [Opening and linking](learn/opening-and-linking.md): Open a record beside the current pane, replace its contents or show a preview.
- [Following a list](learn/following.md): Show the selected record beside a list. Keep a record open to compare it with another.
- [Curated pages](learn/curated-pages.md): Give one record several views. Show them one at a time or side by side.
- [Docks](learn/docks.md): Keep tools such as an inspector or a console open when you switch layouts.
- [Accessibility](learn/accessibility.md): Learn how focus moves between panes and what to check inside each pane.

## Guides

- [Find a task](guides/tasks.md): Open a record, save a layout, protect unsaved edits or fix a blank screen.
- [Define a pane kind](guides/pane-kinds.md): Define what a pane shows, how small it can get and which actions it allows.
- [Lay out panes](guides/layouts.md): Arrange panes in rows, columns or tabs. Save common arrangements as presets.
- [Keep the layout in the URL](guides/url-and-routers.md): Share a layout in a link and make Back and Forward work with your router.
- [Unsaved work and pane state](guides/unsaved-work-and-pane-state.md): Keep a draft, warn before discarding it and add a Save command.
- [Commands and keys](guides/commands-and-keys.md): Change shortcuts and let editors handle the keys they need.
- [Theme and words](guides/theming.md): Change colours, icons and labels. Add a dark theme or translate the controls.
- [Fit Jali into your app](guides/your-app.md): Choose features, add your own controls or run two layouts on one page.
- [Test your layouts](guides/testing.md): Run actions and check the resulting layout without opening a browser.
- [Troubleshooting](guides/troubleshooting.md): Find the cause of a blank layout, a broken link or a shortcut that does nothing.

## Reference

- [jali-layout](reference/core.md): Create a Jali instance, build layouts and control panes from JavaScript.
- [jali-layout types](reference/core/types.md): Look up action signatures, return values and the fields of each core type.
- [jali-layout/react](reference/react.md): Look up React components, props, hooks and return types.
- [Features](reference/features.md): Choose which features to enable and check their imports and options.
- [jali-layout/testing](reference/testing.md): Create a test instance, simulate input and check what a pane reports.
- [Tokens](reference/tokens.md): Find a CSS variable, its light and dark values and its Tailwind equivalent.
- [Parts](reference/parts.md): Find the CSS selectors and state attributes you can use to style each part.
- [Commands](reference/commands.md): Look up a command ID, its shortcuts and when you can run it.

## Examples

- [Overview](examples.md): Try six apps in your browser. Each one shows a different way to arrange panes.
- [Data Studio](examples/data-studio.md): Browse tables, follow related records and compare query results in panes.
- [Loan review](examples/loan-review.md): Review a mortgage application with the documents and figures side by side.
- [Markets](examples/markets.md): Track shares, bonds and currencies across a set of trading desks.
- [Studio](examples/studio.md): Follow an audio recording across the transcript, timeline and mixer.
- [Trips](examples/trips.md): Plan a week in Thailand. Compare hotels and check each day’s route on the map.
- [Netrunner](examples/netrunner.md): Inspect packets and measure a connection as you work through a network lesson.
