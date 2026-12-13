# jali-layout

A new layout primitive for React apps. Split any part of your app into adaptive tiling panes, from two side by side to over a dozen in rows, columns and tabs. You describe each pane once; your users arrange them the way they work, on any screen.

```sh
npm install jali-layout
```

React 18.2 or later is an optional peer: the framework-free core (`jali-layout`) needs nothing.

```tsx
import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { JaliRoot, definePane } from "jali-layout/react";
import { urlSync } from "jali-layout/url";
import "jali-layout/styles.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params, openBeside }) => (
    <button onClick={() => openBeside(note({ id: params.id + 1 }))}>
      Open note {params.id + 1}
    </button>
  ),
});

const jali = createJali({
  panes: [note],
  layout: row(note({ id: 1 }), note({ id: 2 })),
  features: [urlSync()], // the layout in the address; or defaultFeatures() from "jali-layout/features" for all of Jali's usual ones
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
```

Jali fills the box you give it, so that box needs a height. Here the box is the whole window:

```css
html,
body,
#root {
  height: 100%;
  margin: 0;
}
```

Without a height the panes have none either; in development a console warning says so. The [quickstart](https://jali.ramizrahman.com/get-started/quickstart) goes further: your own top bar, theming, and the CSS layers.

## Fixed panes with Lite

For a fixed set of resizable panes, import `LiteRoot` and its stylesheet. Each pane id needs a matching title and React content. Tabs keep their content mounted. The optional storage key remembers sizes and tab choices. Save draft text in your app.

```tsx
import { LiteRoot, pane, row, tabs } from "jali-layout/lite";
import "jali-layout/lite.css";

const slot = (id: string) => pane({ kind: "panel", params: {} }, { id });
const initial = row(slot("list"), tabs(slot("notes"), slot("plan")));

export function Notebook() {
  return (
    <div style={{ height: 480 }}>
      <LiteRoot
        initial={initial}
        storageKey="notebook-layout"
        panels={{
          list: { title: "List", content: <p>Field visit</p> },
          notes: { title: "Notes", content: <textarea aria-label="Notes" /> },
          plan: { title: "Plan", content: <textarea aria-label="Plan" /> },
        }}
      />
    </div>
  );
}
```

See [the Lite guide](https://jali.ramizrahman.com/get-started/quickstart#fixed-panes-with-lite) for controls and sizing. Use `JaliRoot` for adding, closing or rearranging panes.

## Entries

| Import                                                                                                                                                                                                                               | What it holds                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `jali-layout`                                                                                                                                                                                                                        | Kinds, layouts, `createJali`, actions, events, ports, commands. No framework.                               |
| `jali-layout/react`                                                                                                                                                                                                                  | `<JaliRoot>`, `definePane`, the hooks and the chrome parts                                                  |
| `jali-layout/lite`, `jali-layout/lite.css`                                                                                                                                                                                           | `LiteRoot`, layout builders and the fixed-pane stylesheet                                                   |
| `jali-layout/page`                                                                                                                                                                                                                   | `definePage`: a curated page, opt-in                                                                        |
| `jali-layout/features`                                                                                                                                                                                                               | `defaultFeatures()`: the address, ⌘K, Settings, the chooser and `data-pressed`                              |
| `jali-layout/url`, `jali-layout/persist`, `jali-layout/palette`, `jali-layout/settings`, `jali-layout/chooser`, `jali-layout/rename`, `jali-layout/pop-out`, `jali-layout/pressed`, `jali-layout/docks`                              | One feature each: an app ships only the features it imports                                                 |
| `jali-layout/testing`                                                                                                                                                                                                                | `createTestJali` and what a rendered pane would report                                                      |
| `jali-layout/styles.css`, `jali-layout/base.css`, `jali-layout/dialogs.css`, `jali-layout/shelf.css`, `jali-layout/page.css`, `jali-layout/popout.css`, `jali-layout/docks.css`, `jali-layout/theme.css`, `jali-layout/tailwind.css` | The styles, in the `jali` cascade layer (`base.css` + optional per-feature sheets, or `styles.css` for all) |
| `jali-layout/adapter`                                                                                                                                                                                                                | For a framework adapter. **May change in any minor version.**                                               |

## Docs, here too

`docs/` in this package holds the docs for the installed version, as Markdown: `node_modules/jali-layout/docs/README.md`
lists every page. A coding agent should read `docs/get-started/coding-agents.md` before writing Jali code.
