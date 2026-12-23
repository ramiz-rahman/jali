# Why Jali

Decide whether your app needs an adaptive workspace, a docking layout or a simple splitter.

**Choose Jali when people need to open related views without losing their place.** A support agent can open an order beside a list, then pull up an earlier order to compare the two. On a wide screen, all three panes fit side by side. On a phone, the agent can switch between them.

If your app only needs a draggable divider between two fixed panels, a [simple splitter](../compare/react-resizable-panels.md) is a smaller starting point.

[Try the order demo](https://jali.ramizrahman.com/#follow) · [Check bundle sizes](#what-it-costs) · [Migrate an existing app](../migrate.md)

## What Jali is built around

You define a pane once. Its **kind** tells Jali what to render. Its **parameters** identify the record. For example, `order({ id: 1048 })` identifies one order wherever it appears in the workspace.

That gives you a choice when someone clicks a new row. Let the detail pane [follow the selection](../learn/following.md), or let the person choose **Keep** and open the next order beside it. The same React component handles both orders.

## When Jali is the better choice

| What people need | What you provide |
| --- | --- |
| Keep working as the window narrows | Set a minimum size for each pane. Jali [folds panes into tabs](../learn/fitting.md) and restores them when space returns. |
| Send a colleague the same view | Enable [`urlSync()`](../guides/url-and-routers.md). The link identifies the open records. Your app loads the data and checks access. |
| Move between panes without a mouse | Give panes clear titles. Jali handles [F6 navigation, keyboard resizing and announcements](../learn/accessibility.md). |
| Avoid losing an edit | [Report a draft as unsaved](../recipes/preserve-state.md). Jali asks before a change would discard it. Your app decides how to save it. |

The layout engine is dependency-free TypeScript. You can [test opening, closing and folding](../guides/testing.md) without rendering a React component.

## When another library is the better choice

Start with the interaction your app depends on. Each comparison shows the same two editors in both libraries.

| If you need… | Compare |
| --- | --- |
| A fixed sidebar and content area with a draggable divider, or a small docking layout | [React Resizable Panels](../compare/react-resizable-panels.md) |
| Precise placement relative to named editor groups | [Dockview](../compare/dockview.md) |
| A saved model of tabsets and border panels | [FlexLayout](../compare/flexlayout.md) |
| A docking manager that hosts existing DOM widgets | [Golden Layout](../compare/golden-layout.md) |
| A tiling tree managed by your own React state | [React Mosaic](../compare/react-mosaic.md) |

## Compare the same app

In our [two-editor benchmark](../compare/benchmarks.md), **Jali 0.4.0 added 108.8 KiB** above a plain React app. React Resizable Panels’ `Group` added 17.8 KiB. Only Dockview added more than Jali, and only FlexLayout used more main-thread time during window resizing.

The benchmark measures a fixed split. To see what the extra code does, [open Data Studio](https://jali.ramizrahman.com/apps/data-studio/?preset=launch-chain), select a launch and narrow the window. Watch how the launch list, selected launch and rocket share the space.

## What it costs

These are 0.4.0’s sizes. Lite and CompactRoot are new in it. The examples below have different controls and styles from the published benchmark. They are also built with Vite, which makes a smaller Jali bundle than the benchmark’s esbuild.

| Choose | Use it when | Gzipped JS + CSS |
| --- | --- | ---: |
| [LiteRoot](quickstart.md#fixed-panes-with-lite) | The set of panes is fixed. People resize splits and switch tabs. | 12.6 KiB |
| [CompactRoot](https://jali.ramizrahman.com/apps/data-studio/compact.html) | You want a pane switcher and supply your own controls to open and close editors. | 59.8 KiB |
| [JaliRoot](quickstart.md) | You want headers, menus, draggable dividers and drag-and-drop rearrangement. | 100.7 KiB |

The CompactRoot and JaliRoot examples both use `persistLayout()`. The [installation guide](installation.md#bundle-size) also measures JaliRoot with no optional features and with `defaultFeatures()`.

## At a glance

These are gzipped sizes. The adapter column counts Jali’s React bindings. The figures exclude React, React DOM and app code.

| What the app uses | Core | Adapter | Styles |
| --- | --- | --- | --- |
| Fixed panes with `LiteRoot` | 8.8 KiB | 3.0 KiB | 0.7 KiB |
| One kind of pane, no optional features | 64.5 KiB | 29.2 KiB | 6.7 KiB |
| Three panes with editor tabs, `CompactRoot` and `persistLayout()` | 58.5 KiB | 1.0 KiB | 0.4 KiB |
| Three panes with editor tabs, `JaliRoot` and `persistLayout()` | 64.9 KiB | 29.2 KiB | 6.7 KiB |
| One kind of pane with `defaultFeatures()` | 70.8 KiB | 31.8 KiB | 7.4 KiB |
| An instance without React | 57.5 KiB | | |
| Layout builders, open, close, fit and serialisation | 12.3 KiB | | |

We ran `pnpm size` for 0.4.0 on 23 December 2026. It minifies production builds and measures each part with gzip. Figures are rounded separately (1 KiB is 1,024 bytes). See [Features](../guides/your-app.md#choose-features) for the cost of each option.

## Before you choose

### Does it work with server rendering and Next.js?

Yes. Installation has [a complete Next.js page](installation.md#next-js-app-router). Elsewhere, wrap the workspace in `<ClientOnly>` to wait for the browser to measure the available space. To include pane content in the server HTML, [give the first render matching inputs on both sides](installation.md#server-rendering-next-astro-remix).

### Does it work with Vue, Svelte or Solid?

React has a dedicated adapter. For other frameworks, register the `<jali-workspace>` custom element with `defineWorkspaceElement()` from `jali-layout/vanilla`, new in 0.4.0. [Field notes](../examples/data-studio.md#panes-without-a-framework) shows how.

### Does it work with React Native?

No. Jali renders to the DOM.

### Can panes float and overlap?

Layout panes tile in rows, columns and tabs. Add `floats()` to move individual panes over the tiles. Docks can float too. `popOut()` opens panes in windows of their own.

### Which versions are stable?

Jali is pre-1.0. The public core, React, feature, page and testing APIs are being stabilised. The `jali-layout/adapter` entry for framework authors can change in any minor release.
