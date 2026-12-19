# Why Jali

Compare layout libraries by how they handle narrow screens, links, keyboard controls and bundle size.

Choose Jali if people need to keep several records open as the window changes size. If you only need a resizable split, start with a smaller library.

We checked the Workspace and dockview entries on 18 December 2026. Other entries reflect the project documentation we reviewed on 22 November 2026. “Not stated” means the docs we read did not cover it.

## What Jali is built around

Most layout libraries give people a docking surface: drag tabs and groups anywhere, and save the result. Jali starts from a different question: **what should the app show when there isn't room for everything?**

- **Fold, never squeeze.** Each kind of pane declares its minimum width and height. When the window is too small, Jali folds panes into tabs of their neighbours, in an order that protects the pane you are working in. When room returns, they come back to their exact place. See [How a layout fits](../learn/fitting.md).
- **Panes show objects.** A pane is a kind plus params (`order({ id: 7 })`), not a component instance. That is what makes a layout fit in a link, lets a detail follow a list's selection, and lets one object have one pane.
- **The address is the layout.** With `urlSync()`, a link reopens the same panes in the same places, and Back and Forward step through deliberate changes. See [Keep the layout in the URL](../guides/url-and-routers.md).
- **Typed refusals.** Every action returns what happened, or why it didn't (`{ ok: false, reason: "unsaved" }`). Nothing throws at a person's click.
- **A framework-free core.** The layout, fitting, actions and keys are plain TypeScript with no dependencies. React is one adapter.

## Compare the same app

[See the measured cost of two editors](../compare/benchmarks.md), download the data or run the test yourself. For code and trade-offs, compare Jali with [Dockview](../compare/dockview.md), [React Resizable Panels](../compare/react-resizable-panels.md), [FlexLayout](../compare/flexlayout.md), [Golden Layout](../compare/golden-layout.md) or [React Mosaic](../compare/react-mosaic.md).

## At a glance

| | Jali | dockview | FlexLayout | react-mosaic | Golden Layout | react-resizable-panels Workspace |
| --- | --- | --- | --- | --- | --- | --- |
| Frameworks | React (core has none) | React, Vue, Angular, plain TS | React | React | Plain JS; guides for React and Angular | React |
| Runtime dependencies | None | "Zero dependencies" | "only dependency is React" | Built on react-dnd | Not stated | Not stated |
| Licence | Apache-2.0 | MIT (an enterprise add-on is commercial) | MIT | Apache-2.0 | MIT | MIT |
| Splits and tabs | Rows, columns, tab stacks | Grids, split views, tab groups | Rows, tabsets, borders | N-ary splits, tabs | Not stated in the README | Groups, panels and tabsets in `Workspace` |
| Drag to rearrange | Yes | Yes | Yes | Yes | Yes | Drag tabs and tabsets |
| Floating panels | Panes and docks (unreleased) | Floating groups | Floating panels | Not stated | Not stated | Floating tabsets |
| Pop out to a window | Multiple panes (development) | Popout windows | Popout windows | Not stated | Native popout windows | `usePopoutWindows` |
| Save and restore | Layout JSON, the URL, presets | Serialisation | `toJson` / `fromJson` | Controlled tree value | Load and save layouts | `defaultLayout`, `getLayout` |
| Too little room | Panes fold into tabs and return | Not stated | Tab overflow menu | Not stated | Not stated | Min and max sizes; panels can collapse |
| Layout in the URL | Yes, with `urlSync()` | Not stated | Not stated | Not stated | Not stated | Not stated |
| Keyboard and ARIA | Keyboard shortcuts and accessible dividers, tabs and dialogs | Keyboard docking in Enterprise | ARIA roles, configurable keymap | Not stated | Not stated | Keyboard tab moves and announcements |

Dockview offers layout history, keyboard docking and auto-hide edge groups in [Enterprise](https://dockview.dev/docs/overview/licence/). Jali includes undo and keyboard moves in its open-source package.

Sources include [dockview](https://dockview.dev/), [FlexLayout](https://github.com/caplin/FlexLayout), [react-mosaic](https://github.com/nomcopter/react-mosaic), [Golden Layout](https://github.com/golden-layout/golden-layout), [react-resizable-panels](https://github.com/bvaughn/react-resizable-panels).

## When another library is the better choice

- **Choose dockview** for an IDE-style docking surface with floating groups, or if your app is built with Vue or Angular.
- **Choose FlexLayout** for a React docking layout with border panels around the edges and tabs that pop out into floating panels.
- **Choose react-mosaic** for a tiling window manager in React where you want to own the tree as controlled state.
- **Choose Golden Layout** for a framework-free layout manager with native popout windows.
- **Choose react-resizable-panels** for resizable splits with `Group` or a tree of splits and tabsets with `Workspace`.

## When Jali is the better choice

- People open records from other records, and the layout must stay usable as they do: on a laptop, on a large screen, and on a phone.
- A link should reopen exactly what someone was looking at, and Back should undo a layout change.
- A detail pane should follow the selection in a list.
- You want keyboard access, screen reader announcements and focus handling done for you, and checked by tests.
- You want to ship only the features you use, and test layouts without a browser (`jali-layout/testing`).

## What it costs

These measurements use the development branch. **Unreleased** features include Lite, floating panes and floating docks.

For a list, a detail pane and two editor tabs, [Lite](quickstart.md#fixed-panes-with-lite) ships **11.4 KiB of JavaScript** and **0.7 KiB of CSS**. The panes are fixed. People can switch tabs and resize splits. Lite remembers sizes and tab choices on this device.

[Compact editors](https://jali.ramizrahman.com/apps/data-studio/compact.html) uses the full `createJali` instance with `persistLayout()` and the unreleased `CompactRoot` renderer. It ships **59.1 KiB of JavaScript** and **0.4 KiB of CSS**. People can switch panes in a toolbar. The app supplies controls to open and close editors.

The same arrangement with `JaliRoot` and `persistLayout()` ships **90.9 KiB of JavaScript** and **6.6 KiB of CSS**. Choose it for built-in headers, menus, draggable dividers and drag-and-drop rearrangement.

The React parts column counts Jali’s adapter. React itself, React DOM and the app’s own code are excluded.

| What the app uses | Core | React parts | Styles |
| --- | --- | --- | --- |
| Fixed panes with `LiteRoot` | 8.4 KiB | 3.1 KiB | 0.7 KiB |
| One kind of pane, no optional features | 63.6 KiB | 26.8 KiB | 6.6 KiB |
| Three panes with editor tabs, `CompactRoot` and `persistLayout()` | 58.1 KiB | 1.0 KiB | 0.4 KiB |
| Three panes with editor tabs, `JaliRoot` and `persistLayout()` | 64.0 KiB | 26.8 KiB | 6.6 KiB |
| One kind of pane with `defaultFeatures()` | 69.9 KiB | 29.4 KiB | 7.4 KiB |
| An instance without React | 57.4 KiB | | |
| Layout builders, open, close, fit and serialisation | 12.1 KiB | | |

We ran `pnpm size` on 19 December 2026 at revision `9b6e69cd`. It minifies production builds and measures each part with gzip. Figures are rounded separately (1 KiB is 1,024 bytes). See [Features](../guides/your-app.md#choose-features) for the cost of each option.

## Before you choose

### Does it work with server rendering and Next.js?

Yes. `jali-layout/react` is marked `"use client"`. Jali measures its box to fit its panes, so on a page a server renders it mounts in the browser, in `<ClientOnly>`; it can also render on the server and hydrate without a mismatch when both sides get the same inputs. See [Server rendering](installation.md#server-rendering-next-astro-remix).

### Does it work with Vue, Svelte or Solid?

Not yet. The core (`jali-layout`) has no framework, and `jali-layout/adapter` holds what an adapter needs, but only the React adapter exists.

### Does it work with React Native?

No. Jali renders to the DOM.

### Can panes float and overlap?

Layout panes tile in rows, columns and tabs. In development, add `floats()` to move individual panes over the tiles. Docks can float too. The feature `popOut()` opens multiple panes in separate windows. Version 0.3.1 supports one Picture-in-Picture window on desktop Chrome and Edge.

### Which versions are stable?

Jali hasn't reached 1.0 yet. The public entries (`jali-layout`, `jali-layout/react`, the feature entries, `jali-layout/page` and `jali-layout/testing`) are the API being stabilised for 1.0. `jali-layout/adapter`, for framework adapters, is outside that promise: it may change in any minor version.
