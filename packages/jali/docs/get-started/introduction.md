# Introduction

Learn how Jali handles several views on one screen and when a simpler layout will do.

Imagine a support agent reading a ticket. They need the order history beside the ticket and a place to draft a reply. In Jali, each of those views is a **pane**.

You decide what goes in each pane and how much room it needs. People can open, resize and rearrange panes as they work. Jali fits them into the available space.

- [Evaluate Jali](why-jali.md): Compare layouts, see bundle sizes and decide whether Jali fits your app.

- [Build your first app](quickstart.md): Open two notes side by side, resize them and share the layout in a link.

- [Look up an API](../reference/overview.md): Start with ten common names or go straight to the React and core references.

[Try the example apps](../examples.md) · [Find a task](../guides/tasks.md) · [Troubleshoot a problem](../guides/troubleshooting.md) · [Migrate an existing app](../migrate.md)

## What it gives you

### Panes that fold instead of squeeze

Each [pane kind](key-concepts.md#kind) says the narrowest and shortest it can be and still work. When the window is too small for every pane, Jali folds some of them into tabs of their neighbours. It never squeezes a tiled pane below its minimum. When the room comes back, so do the panes.

The pane you are working in, the pane it was opened from, and the details it opened fold last. On a phone, Jali shows one pane at a time; widen the window and the arrangement you had comes back.

### Focus, undo and the keyboard

Press **F6** to move focus to the next pane. **Shift+F6** goes back. You can undo a close or bring back a pane you tucked away. With the command palette enabled, press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to find a command.

A pane can report unsaved work, such as an edited query that hasn't run. Jali asks before any change would lose it.

### A detail that follows a list

Open a record from a list, and the record's pane follows the list's selection: move down the list and the detail shows each row in turn. It waits until the selection rests, so holding a key doesn't load every row on the way. **Keep** the detail to hold it on one record.

### The layout in the address

With the `urlSync()` feature, the layout is written into the URL. A link opens the same panes in the same places, and Back and Forward step through the changes people made. If your app has a router, the router can own the address instead.

### Curated pages

For work that centres on one item, such as reviewing a loan application, you can design a page: a set of views in tabs, with a list of items beside it.

- In **Single view**, people see one view at a time, like any web app, and links open in a sheet over it.
- In **Split view**, they lay the views out side by side, starting from the layout you designed.

### Only what you use

Everything beyond laying out panes is a feature you pass in: the address, the ⌘K palette, Settings, renaming, Pop out. An app ships only the features it imports. See [Features](../guides/your-app.md#choose-features).

## One package

`jali-layout` is one package, with an entry for each part:

- [`jali-layout`](../reference/core.md): pane kinds, layouts, `createJali`, actions and events. No framework.
- [`jali-layout/react`](../reference/react.md): `<JaliRoot>`, `definePane`, the hooks and the parts you place in your own chrome.
- One entry per feature, such as `jali-layout/url` and `jali-layout/palette`, and [`jali-layout/features`](../reference/features.md) for Jali's usual set.
- [`jali-layout/testing`](../reference/testing.md) for your tests. To give an AI model your panes as tools, see [Let an agent arrange panes](../guides/your-app.md#let-an-agent-arrange-panes).

```sh
npm install jali-layout
```

## When not to use it

- **An app that shows one view at a time.** If people never need two things on screen together, a router and ordinary pages are simpler.
- **A dashboard of fixed tiles.** Jali is for panes that people open, close, move and resize. A grid of charts that never changes shape doesn't need a layout tree.
- **A desktop of overlapping windows.** Jali tiles panes. [`floats()`](../reference/features.md#floats) and [`popOut()`](../reference/features.md#popout) take a few of them out of the tiles. A screen where most windows overlap needs a window manager.
- **A single resizable split.** If you only need a divider between two views, a splitter library can ship less code. [Compare measured sizes](why-jali.md#what-it-costs).

## Next

- [Installation](installation.md): Add Jali to a Vite, Next.js or other React app.

- [Quickstart](quickstart.md): Build the smallest app, step by step.

- [Key concepts](key-concepts.md): The words Jali uses, and what each one means.
