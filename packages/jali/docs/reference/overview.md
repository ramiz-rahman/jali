# API overview

Start with the first ten names, add common helpers as your app grows, and skip the advanced APIs until you need them.

**Unreleased**. The development branch adds `docks`, `floats`, `LiteRoot` and `CompactRoot`, marked below. All ten names in Tier 1 are in 0.3.1. [Check your version](../get-started/upgrading.md).

Most React apps only need ten exports to get started. Everything else is opt-in as your app grows, or intended for custom framework adapters and headless tests.

## Tier 1: The first 10 names

Learn these ten names first, alongside `jali-layout/styles.css` for the default theme and pane layout. Together they define pane kinds, build a starting layout, render the panes and wire up URL history and Jali's built-in dialogs.

| # | Name | Import from | What it does |
| --- | --- | --- | --- |
| 1 | [`createJali`](core.md#createjali) | `jali-layout` | Create the instance with your pane kinds, starting layout and features. |
| 2 | [`row`](core.md#row) | `jali-layout` | Place panes or nested splits side by side. |
| 3 | [`column`](core.md#column) | `jali-layout` | Stack panes or nested splits vertically. |
| 4 | [`tabs`](core.md#tabs) | `jali-layout` | Group panes into a tab stack. |
| 5 | [`definePane`](react.md#definepane) | `jali-layout/react` | Declare a pane kind: its params, title, minimum width and React component. |
| 6 | [`JaliRoot`](react.md#jaliroot) | `jali-layout/react` | Render the panes, dialogs and live region, and start keyboard and history listeners. |
| 7 | [`useJali`](react.md#usejali) | `jali-layout/react` | Read the nearest instance inside `<JaliRoot>` to call `jali.actions` or inspect state. |
| 8 | [`usePane`](react.md#usepane) | `jali-layout/react` | Read the current pane's typed params and `openBeside`, `openHere`, `peek` and `select` from any child component. |
| 9 | [`defaultFeatures`](features.md#defaultfeatures) | `jali-layout/features` | Enable Jali's usual set of features in one call: URL sync, ⌘K palette, Settings, chooser and `data-pressed`. |
| 10 | [`urlSync`](features.md#urlsync) | `jali-layout/url` | Sync the layout with the browser address bar (or a router via `routerLocation`) for shareable links, reload and Back/Forward. |

```tsx
import { column, createJali, row, tabs } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { definePane, JaliRoot, useJali, usePane } from "jali-layout/react";
import { urlSync } from "jali-layout/url";

function NoteToolbar() {
  const jali = useJali();
  const { params, openBeside } = usePane(note);
  return (
    <div>
      <button type="button" onClick={() => openBeside(note({ id: params.id + 1 }))}>
        Open next note
      </button>
      <button type="button" onClick={() => jali.dialogs.openPalette()}>
        Commands
      </button>
    </div>
  );
}

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  width: { min: 260, comfortable: 420 },
  Component: () => <NoteToolbar />,
});

const layout = row(
  note({ id: 1 }),
  column(note({ id: 2 }), tabs(note({ id: 3 }), note({ id: 4 }))),
);

const jali = createJali({
  panes: [note],
  layout,
  features: [...defaultFeatures(), urlSync({ sizes: "link" })],
});

export function App() {
  return (
    <div style={{ height: "100vh" }}>
      <JaliRoot jali={jali} />
    </div>
  );
}
```

For a complete runnable starter with CSS, see the [Quickstart](../get-started/quickstart.md).

## Tier 2: Common additions

Add these as your app needs React lifecycle safety, persistent pane state, local layout saving, header controls, toasts, curated pages or specialised layouts.

| Name | Import from | When to add it | Status |
| --- | --- | --- | --- |
| [`useCreateJali`](react.md#usecreatejali) | `jali-layout/react` | Create one instance per component mount, safe for React Strict Mode and server rendering. | 0.3.1 |
| [`usePaneState`](react.md#usepanestate) | `jali-layout/react` | Keep drafts, sort order or scroll state across folds, tabs and reloads. | 0.3.1 |
| [`persistLayout`](features.md#persistlayout) | `jali-layout/persist` | Save the layout in local storage across reloads and preset switches without putting it in the URL. | 0.3.1 |
| [`PaneHeaderActions`](react.md#paneheaderactions) | `jali-layout/react` | Render a pane's own header buttons via a portal so local React contexts inside the pane reach them. | 0.3.1 |
| [`JaliToasts`](react.md#jalitoasts) | `jali-layout/react` | Built-in toast stack with Undo for Jali's `toast` events, passed to `<JaliRoot overlays={<JaliToasts />} />`. | 0.3.1 |
| [`definePage`](react.md#definepage) | `jali-layout/page` | Build a curated page with Single view and Split view tabs centred on one record. | 0.3.1 |
| [`docks`](features.md#docks) | `jali-layout/docks` | Keep app-lifetime tools (such as a console or inspector) at the edges or floating over the layout. | Unreleased |
| [`floats`](features.md#floats) | `jali-layout/floats` | Let people detach tiled panes into movable, resizable floating boxes. | Unreleased |
| `LiteRoot` | `jali-layout/lite` | Render a fixed set of panes with resizable splits and folding tabs, without opening or closing panes. | Unreleased |
| `CompactRoot` | `jali-layout/compact` | Render a persistent React layout with a pane toolbar and app-supplied controls. | Unreleased |

Also in React once your panes get richer: [`useUnsaved`](react.md#useunsaved) warns before closing a pane with edits, [`useTitle`](react.md#usetitle) updates a pane's title once data loads, [`useActivity`](react.md#useactivity) marks loading or errors, [`useCommands`](react.md#usecommands) adds pane commands to ⌘K, and [`usePaused`](react.md#usepaused) pauses polling while a pane is out of sight.

## Tier 3: Advanced and adapter APIs

You can skip every API in this tier on day one. Come back to them only when you build custom chrome, a router or storage integration, headless tests or a renderer for another framework.

- **Framework adapters (`jali-layout/adapter`)**: `DomPort`, `storeOf`, `createJaliStore`, pure `layout` operations and gesture helpers for building a Solid, Vue or custom DOM renderer. This entry may change in any minor release. Ordinary apps never import it.
- **Custom ports and headless helpers ([`jali-layout`](core.md#the-address-and-storage))**: custom `StoragePort`, `LocationPort` or `UrlWriter` implementations, `memoryLocation`, `memoryStorage`, `listCommands`, `runCommand`, `edgeScroll`, `keyBelongsToContent` and full `en` message translations.
- **Custom chrome, parts and icons ([`jali-layout/react`](react.md#parts))**: placing `<JaliView />` beside your own bars with `<Shelf />`, `<PageBar />`, `<Menu />`, `<IconButton />`, `<Activity />`, `<KindIcon />`, custom `<JaliRoot parts={...} icons={...} />`, and fine-grained subscriptions (`useJaliState`, `useJaliModel`, `useJaliEvent`, `useFollowers`, `useIsShown`).
- **Testing helpers ([`jali-layout/testing`](testing.md))**: `createTestJali`, `testJaliOptions`, `reportUnsaved`, `reportPaneState`, `discardQuestion` and `answerDiscard` for running layout and unsaved-work tests without a browser.

## Reference pages

- [Quickstart](../get-started/quickstart.md): Build a two-note React app using the Tier 1 names.

- [jali-layout](core.md): Core instance creation, layout builders, params, ports and commands.

- [jali-layout/react](react.md): React root, definePane, hooks, chrome parts and icons.

- [Features](features.md): Opt-in features: URL sync, persistence, palette, docks and floats.
