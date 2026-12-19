# Quickstart

Build a note that opens another note beside it, or use Lite for a fixed set of panes.

This page builds a small app, one file at a time: a note with a button that opens the next note beside it. The finished app is [`examples/minimal`](https://github.com/ramiz-rahman/jali/tree/master/examples/minimal) in the repo, which adds a launcher and makes the panes the page's `<main>`.

You need Node and a React app. Start from a new one, or skip this step and use your own:

```sh
npm create vite@latest notes -- --template react-ts
cd notes
```

*Live demo on the site: What you are building, running. Click a note's button to open the next note beside it, then drag the line between them.*

## Run the example

Install `jali-layout`. Replace the Vite starter’s `src/main.tsx` and create `src/app.css` with these two files. Press ⌘K on macOS or Ctrl+K on Windows and Linux to open the palette.

`main.tsx`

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
`app.css`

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

## Build it step by step

### Install Jali

```sh
npm install jali-layout
```

One package: `jali-layout` holds the model (the layout, the panes and their commands) and has no framework; `jali-layout/react` renders it. If your app links Jali from a checkout or a monorepo, see [Installation](installation.md#linked-or-in-a-monorepo).

### Define a pane

A [pane kind](key-concepts.md#kind) says what one kind of pane shows and how. This one shows a note.

`note.tsx`

```tsx
import { definePane } from "jali-layout/react";

// A kind of pane: what it shows (its params), its title, and the component that renders it.
export const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,

  Component: ({ params }) => (
    <article className="note">
      <h3>Note {params.id}</h3>
    </article>
  ),
});
```

- `"note"` is the kind's name. Every pane of this kind carries it.
- `params` says what a note pane needs to know: its `id`, a number. A link turns every value into text, so `Number` reads it back as a number.
- `title` names the pane in its header, its tab and ⌘K.
- `Component` renders the pane. It gets the params, typed, along with the functions a pane uses to open other panes.

`note` is now also how you name a note: `note({ id: 1 })` is the [ref](key-concepts.md#ref) of note 1, `{ kind: "note", params: { id: 1 } }`. You use refs to open panes and to write layouts.

### Create the instance

`createJali` makes the [instance](key-concepts.md#instance): it holds the panes, focus, history and settings. It takes the kinds it can show and the [layout](key-concepts.md#layout-tree) it opens on.

`jali.ts`

```tsx
import { createJali } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { note } from "./note";

export const jali = createJali({
  panes: [note],
  layout: note({ id: 1 }),
  features: defaultFeatures(),
});
```

The layout here is one pane, note 1. Several are written the same way: `row(note({ id: 1 }), note({ id: 2 }))` puts panes side by side, and `column(...)` one above the other. See [Lay out panes](../guides/layouts.md).

`features` turns on what Jali does beyond laying out panes. `defaultFeatures()` is Jali's usual set: the layout in the address bar, the ⌘K palette, Settings and the chooser. Reload the page and the layout comes back; Back and Forward step through changes. If the address already holds a layout, that one opens instead. An app that wants less picks each feature from its own entry, and ships only those: see [Features](../reference/features.md).

### Render it

`<JaliRoot>` draws the panes and the features' dialogs, such as the ⌘K palette. While it is on the page, it also turns on the keyboard, Back and Forward, the theme and saving.

`main.tsx`

```tsx
import { createRoot } from "react-dom/client";
import { JaliRoot } from "jali-layout/react";
import "./app.css"; // first: it names the cascade layers
import "jali-layout/styles.css";
import { jali } from "./jali";

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} className="app" />);
```

The panes fill the box you give them, so that box needs a height: here `html`, `body` and `#root` are the full window. To add your own top bar or sidebar, put it inside `<JaliRoot>` with `<JaliView />` where the panes go: the panes take the room it leaves. If the box has no height, the panes have none either, and a warning in the console says so while you develop.

Screen readers meet the panes as a region named "Panes", inside your page's own `<main>`. When Jali is the whole page and it has no `<main>` of its own, pass `landmark: "main"` to `createJali` so the panes are the page's `<main>`.

### Add the styles and the layer line

`jali-layout/styles.css` is Jali's default theme and the panes' layout. Every rule in it sits in a CSS cascade layer named `jali`.

`app.css`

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

The `@layer` line names the order of the layers once. Your resets go in a layer before `jali`; your own styles go after it, or outside any layer, and win without `!important`. With Tailwind, the line is `@layer theme, base, jali, components, utilities;`.

Run the app. You see note 1, filling the window. Press ⌘K (Ctrl+K on Windows and Linux) to see every command.

### Open a pane beside

A pane opens another with `openBeside`. Pass it the ref of what to open.

`note.tsx`

```tsx
import { definePane } from "jali-layout/react";

export const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,

  Component: ({ params, openBeside }) => (
    <article className="note">
      <h3>Note {params.id}</h3>
      <button onClick={() => openBeside(note({ id: params.id + 1 }))}>
        Open the next note beside
      </button>
    </article>
  ),
});
```

Click the button in note 1. Note 2 opens to its right, and focus stays in note 1, so you can keep working where you were. Drag the line between them to resize.

Click note 1's button again. Note 2 is already beside it, so Jali opens no copy: it lights note 2 up for a moment and says "Already open". A link never opens a second copy of a pane it opened.

Keep clicking the button in the newest note. Each click opens the next note beside the one you clicked in. When the panes no longer fit at their minimum width, some fold into tabs, and the note you are working in stays on screen. Widen the window and they come back. [How a layout fits](../learn/fitting.md) explains the order, and [Opening and linking](../learn/opening-and-linking.md) explains what `openBeside` does when a pane opens several links.

## Fixed panes with Lite

**Unreleased** — this example requires the development branch.

Lite is in the development build. The 0.3.1 release does not include it.

Choose `jali-layout/lite` when your app has a fixed set of panes. People can resize splits and switch tabs. When space runs out, panes fold into tabs and return when there is room. For opening, closing or dragging panes to new places, use `JaliRoot` above.

Give each pane a unique id and a matching entry in `panels`. Each `LitePanel` has a text title and React content. Give the parent a height and import `jali-layout/lite.css` once.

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

### Layout and storage

Build `initial` with `row`, `column`, `tabs` and `pane`. Change the React `key` on `LiteRoot` to start a different tree. The app can update `panels` at any time. Lite keeps content mounted behind tabs. Scrolling rows, tucked panes and hidden starting panes are unsupported.

The optional `storageKey` saves sizes, tab choices and the last focused panel in local storage so folding keeps it visible after reload. Give each layout its own key. Changing it remounts the panels. Text stays in memory until reload unless your app saves it. If storage is unavailable, the layout still works.

`LiteProps` sets shared minimum sizes in pixels. `minWidth` defaults to 220 and `minHeight` to 120 including the header. `paneCap` defaults to eight visible panes. Set `dir="rtl"` to mirror the layout for a right-to-left language.

### Keyboard and pointer controls

- Press F6 or Shift+F6 to move between visible panes.
- On a tab, use Left and Right to switch, or Home and End to jump to the first or last tab.
- Drag a divider or focus it and use the arrow keys. Shift takes a larger step. Home and End move to the limits.
- Escape cancels a drag. Enter or a double-click resets a divider.

## Troubleshooting

- **Blank page** — check the height of `html`, `body`, `#root` and the workspace’s parent.
- **Missing styles** — import `app.css` before `jali-layout/styles.css` and remove Vite’s starter styles.
- **Module not found** — check the installed version with `npm ls jali-layout`. See [Upgrading](upgrading.md) for the entries in 0.3.1.

## Next

- [Key concepts](key-concepts.md): Every Jali word in one place, with a picture or an example.

- [The layout tree](../learn/layout-tree.md): Rows, columns, stacks and sizes, live.

- [How a layout fits](../learn/fitting.md): What folds when the window is too small, and what comes back first.
