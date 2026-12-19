# jali-layout

A new layout primitive for React apps. Split any part of your app into adaptive tiling panes, from two side by side to over a dozen in rows, columns and tabs. You describe each pane once; your users arrange them the way they work, on any screen.

```sh
npm install jali-layout
```

React 18.2 or later is an optional peer: the framework-free core (`jali-layout`) needs nothing.

In a Vite React project, replace `src/main.tsx` and create `src/app.css`. Run `npm run dev`, then press ⌘K on macOS or Ctrl+K on Windows and Linux.

```tsx
import { createRoot } from "react-dom/client";
import { createJali } from "jali-layout";
import { JaliRoot, definePane } from "jali-layout/react";
import { defaultFeatures } from "jali-layout/features";
import "./app.css";
import "jali-layout/styles.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component({ params, openBeside }) {
    const next = params.id + 1;
    return (
      <div className="note">
        <button onClick={() => openBeside(note({ id: next }))}>Open note {next}</button>
      </div>
    );
  },
});

const jali = createJali({
  panes: [note],
  layout: note({ id: 1 }),
  features: defaultFeatures(),
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} className="app" />);
```

```css
/* Name the layers once. Jali's styles sit in `jali`; anything in a later layer wins without !important. */
@layer base, jali;

@layer base {
  html,
  body,
  #root {
    height: 100%;
    margin: 0;
  }
  body {
    font-family: system-ui, sans-serif;
    background: var(--jali-canvas);
    color: var(--jali-text);
  }
}

/* Jali fills whatever box you give it. */
.app {
  height: 100%;
  display: grid;
}
.note {
  padding: 1rem;
}
```

Jali fills its parent. If the page is blank, check that the parent has a height. The [Quickstart](https://jali.ramizrahman.com/get-started/quickstart) explains the example.

## Fixed panes with Lite

**Unreleased** — Lite, docks and the outer `inset` option require the development branch.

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

See [the Lite guide](https://jali.ramizrahman.com/get-started/quickstart#fixed-panes-with-lite) for controls and sizing. Use `JaliRoot` for built-in controls to add, close and rearrange panes. The unreleased `CompactRoot` from `jali-layout/compact` uses the same instance with a smaller pane toolbar. Import `jali-layout/compact.css`, supply a label and render each pane from the child function. See [Compact editors](https://github.com/ramiz-rahman/jali/blob/master/examples/data-studio/src/compact.tsx).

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
