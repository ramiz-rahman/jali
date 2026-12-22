# jali-layout

**A new layout primitive for React.** Define a pane once. Open it for any record, put two records side by side or group them in tabs. When space runs out, Jali folds panes into tabs and restores them as the window widens.

[Try Trips](https://jali.ramizrahman.com/apps/trips/?preset=plan) · [Quickstart](https://jali.ramizrahman.com/get-started/quickstart) · [Playground](https://jali.ramizrahman.com/apps/playground/) · [Six example apps](https://jali.ramizrahman.com/examples) · [API reference](https://jali.ramizrahman.com/reference/overview) · [Migration guides](https://jali.ramizrahman.com/migrate)

```sh
npm install jali-layout
```

Use React 18.2+ or React 19 for this example. The framework-free core has no runtime dependencies.

In a Vite React TypeScript starter, replace `src/main.tsx` and create `src/app.css`. The button opens a second note using the same pane definition.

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

Run `npm run dev` and choose **Open note 2**. Reload the page. Both notes return because `defaultFeatures()` includes URL sync. Press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to see the available commands.

If the page is blank, check that the parent of `JaliRoot` has a height. The [Quickstart](https://jali.ramizrahman.com/get-started/quickstart) walks through the code.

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
| `jali-layout/compact`, `jali-layout/compact.css`                                                                                                                                                                                     | `CompactRoot` with a pane switcher and app-supplied controls (development)                                  |
| `jali-layout/vanilla`                                                                                                                                                                                                                | `mountWorkspace` and the `<jali-workspace>` custom element (development)                                    |
| `jali-layout/floats`                                                                                                                                                                                                                 | `floats()` for movable, resizable panes (development)                                                       |
| `jali-layout/page`                                                                                                                                                                                                                   | `definePage`: a curated page, opt-in                                                                        |
| `jali-layout/features`                                                                                                                                                                                                               | `defaultFeatures()`: the address, ⌘K, Settings, the chooser and `data-pressed`                              |
| `jali-layout/url`, `jali-layout/persist`, `jali-layout/palette`, `jali-layout/settings`, `jali-layout/chooser`, `jali-layout/rename`, `jali-layout/pop-out`, `jali-layout/pressed`, `jali-layout/docks`                              | One feature each: an app ships only the features it imports                                                 |
| `jali-layout/testing`                                                                                                                                                                                                                | `createTestJali` and what a rendered pane would report                                                      |
| `jali-layout/styles.css`, `jali-layout/base.css`, `jali-layout/dialogs.css`, `jali-layout/shelf.css`, `jali-layout/page.css`, `jali-layout/popout.css`, `jali-layout/docks.css`, `jali-layout/theme.css`, `jali-layout/tailwind.css` | The styles, in the `jali` cascade layer (`base.css` + optional per-feature sheets, or `styles.css` for all) |
| `jali-layout/adapter`                                                                                                                                                                                                                | For a framework adapter. **May change in any minor version.**                                               |

## Docs, here too

`docs/` in this package holds the docs for the installed version, as Markdown: `node_modules/jali-layout/docs/README.md`
lists every page. A coding agent should read `docs/get-started/coding-agents.md` before writing Jali code.
