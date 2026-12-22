# API overview

Build a React layout, look up an option or find the hook for a specific task.

[Core API](core.md#createjali) · [React hooks](react.md#inside-a-pane) · [Types](core/types.md) · [Features](features.md) · [Commands](commands.md)

## Your first layout

In a [React TypeScript project](../get-started/quickstart.md#run-the-example), replace `src/main.tsx` with this file. Choose **Open note 2** to put a second note beside the first. Narrow the window to see the notes fold into tabs.

```tsx filename="src/main.tsx"
import { createRoot } from "react-dom/client";
import { createJali } from "jali-layout";
import { definePane, JaliRoot, useCreateJali } from "jali-layout/react";
import "jali-layout/styles.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component({ params, openBeside }) {
    const next = params.id + 1;
    const openNext = () => openBeside(note({ id: next }));
    return <button onClick={openNext}>Open note {next}</button>;
  },
});

function App() {
  const jali = useCreateJali(() =>
    createJali({ panes: [note], layout: note({ id: 1 }) }),
  );
  return (
    <div style={{ height: "80vh", display: "grid" }}>
      <JaliRoot jali={jali} />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
```

- [`definePane`](react.md#definepane) describes every note. The ID tells Jali which note to show.
- [`createJali`](core.md#createjali) registers the pane kinds in [`panes`](core.md#createjali) and sets the starting [`layout`](core.md#createjali). [`useCreateJali`](react.md#usecreatejali) keeps the instance across renders.
- [`JaliRoot`](react.md#jaliroot) fills its container. Give that container a height. If you see a blank screen, [check the parent elements](../guides/troubleshooting.md).

[Try the notes app in the playground](https://jali.ramizrahman.com/apps/playground/?example=notes) or [add URL history in the quickstart](../get-started/quickstart.md).

## Tier 1: The first 10 names

Search for a name such as `usePane` or a specific option such as [`keyboard.scope`](core.md#createjali).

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

## Tier 2: Common additions

The last column says which version a name came in. [Check your version](../get-started/upgrading.md).

| Name | Import from | When to add it | Since |
| --- | --- | --- | --- |
| [`useCreateJali`](react.md#usecreatejali) | `jali-layout/react` | Create one instance per component mount, safe for React Strict Mode and server rendering. | 0.3.1 |
| [`usePaneState`](react.md#usepanestate) | `jali-layout/react` | Keep drafts, sort order or scroll state across folds, tabs and reloads. | 0.3.1 |
| [`persistLayout`](features.md#persistlayout) | `jali-layout/persist` | Save the layout in local storage across reloads and preset switches without putting it in the URL. | 0.3.1 |
| [`PaneHeaderActions`](react.md#paneheaderactions) | `jali-layout/react` | Render a pane's own header buttons via a portal so local React contexts inside the pane reach them. | 0.3.1 |
| [`JaliToasts`](react.md#jalitoasts) | `jali-layout/react` | Built-in toast stack with Undo for Jali's `toast` events, passed to `<JaliRoot overlays={<JaliToasts />} />`. | 0.3.1 |
| [`definePage`](react.md#definepage) | `jali-layout/page` | Build a curated page with Single view and Split view tabs centred on one record. | 0.3.1 |
| [`docks`](features.md#docks) | `jali-layout/docks` | Keep app-lifetime tools (such as a console or inspector) at the edges or floating over the layout. | 0.4.0 |
| [`floats`](features.md#floats) | `jali-layout/floats` | Let people detach tiled panes into movable, resizable floating boxes. | 0.4.0 |
| [`LiteRoot`](lite-compact-vanilla.md#literoot) | `jali-layout/lite` | Render a fixed set of panes with resizable splits and folding tabs, without opening or closing panes. | 0.4.0 |
| [`CompactRoot`](lite-compact-vanilla.md#compactroot) | `jali-layout/compact` | Render a persistent React layout with a pane toolbar and app-supplied controls. | 0.4.0 |
| [`defineWorkspaceElement`](lite-compact-vanilla.md#defineworkspaceelement) | `jali-layout/vanilla` | Render panes without React, in `<jali-workspace>`. | 0.4.0 |

Also in React once your panes get richer: [`useUnsaved`](react.md#useunsaved) warns before closing a pane with edits, [`useTitle`](react.md#usetitle) updates a pane's title once data loads, [`useActivity`](react.md#useactivity) marks loading or errors, [`useCommands`](react.md#usecommands) adds pane commands to ⌘K, and [`usePaused`](react.md#usepaused) pauses polling while a pane is out of sight.

## Tier 3: Advanced and adapter APIs

You can skip every API in this tier on day one. Come back to them only when you build custom chrome, a router or storage integration, headless tests or a renderer for another framework.

- **Framework adapters (`jali-layout/adapter`)**: `DomPort`, `storeOf`, `createJaliStore`, pure `layout` operations and gesture helpers for building a Solid, Vue or custom DOM renderer. This entry may change in any minor release. Ordinary apps never import it.
- **Custom ports and headless helpers ([`jali-layout`](core.md#the-address-and-storage))**: custom `StoragePort`, `LocationPort` or `UrlWriter` implementations, `memoryLocation`, `memoryStorage`, `listCommands`, `runCommand`, `edgeScroll`, `keyBelongsToContent` and full `en` message translations.
- **Custom chrome, parts and icons ([`jali-layout/react`](react.md#parts))**: placing `<JaliView />` beside your own bars with `<Shelf />`, `<PageBar />`, `<Menu />`, `<IconButton />`, `<Activity />`, `<KindIcon />`, custom `<JaliRoot parts={...} icons={...} />`, and fine-grained subscriptions (`useJaliState`, `useJaliModel`, `useJaliEvent`, `useFollowers`, `useIsShown`).
- **Testing helpers ([`jali-layout/testing`](testing.md))**: `createTestJali`, `testJaliOptions`, `reportUnsaved`, `reportPaneState`, `discardQuestion` and `answerDiscard` for running layout and unsaved-work tests without a browser.

## Reference pages

- [Quickstart](../get-started/quickstart.md): Open notes side by side and share a layout in a link.

- [jali-layout](core.md): Core instance creation, layout builders, params, ports and commands.

- [jali-layout/react](react.md): React root, definePane, hooks, chrome parts and icons.

- [Features](features.md): Opt-in features: URL sync, persistence, palette, docks and floats.
