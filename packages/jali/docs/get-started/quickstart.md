# Quickstart

Build a React app that opens notes side by side and remembers the layout in a link.

*Live demo on the site: Choose Open note 2. Drag the divider on a wide screen or switch tabs on a narrow one. This preview resets on reload. The app you build below keeps its layout in the URL.*

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=notes) to try the notes app without installing anything. Download the project to test browser history and reloads.

## Run the example

You’ll need Node.js and npm.

Start a React TypeScript project. If you already have one, skip these commands.

```sh
npm create vite@latest notes -- --template react-ts
cd notes
```

Install Jali in the project folder.

```sh
npm install jali-layout
```

In the Vite starter, replace `src/main.tsx` and create `src/app.css`. For an existing app, [mount Jali inside your page](installation.md) and keep your current React root.

`src/main.tsx`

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
`src/app.css`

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

```sh
npm run dev
```

Open the address Vite prints, then try three things.

1. Choose **Open note 2**. The address changes as the second note opens.
2. Narrow the window until the notes share a tab strip. Widen it to bring them back side by side.
3. Reload the page. Both notes return. Copy the URL into a new tab to open the same layout there.

If the page is blank, [check the workspace height](#troubleshooting).

## Build it step by step

The app is ready to use. To see how the pieces fit together, split the same example into three files under `src/`. Keep `app.css` and replace `main.tsx` in step 3.

### Define a pane

A [pane kind](key-concepts.md#kind) is a reusable definition. Each note uses the same component and gets its own ID.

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

- `params` declares the data a note needs. `Number` converts an ID from the URL back into a number.
- `title` labels the pane in its header, tab and command palette.
- `Component` receives the typed parameters and renders the note.

Calling `note({ id: 1 })` gives you a [reference](key-concepts.md#ref) to a specific note. Use that reference anywhere Jali needs to know which note to show.

### Create the instance

Use `createJali` to register the pane kinds and choose a starting layout. Create the [instance](key-concepts.md#instance) once so it keeps its layout and focus across React renders.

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

This app starts with note 1. To start with two notes side by side, import `row` from `jali-layout` and set `layout` to `row(note({ id: 1 }), note({ id: 2 }))`. Use [`column` or `tabs`](../guides/layouts.md) for other arrangements.

`defaultFeatures()` includes URL sync, which restores open notes on reload. It also adds the command palette, settings and a pane chooser. You can [pick features individually](../reference/features.md).

### Render it

`<JaliRoot>` renders the workspace and connects it to the keyboard and browser history.

`main.tsx`

```tsx
import { createRoot } from "react-dom/client";
import { JaliRoot } from "jali-layout/react";
import "./app.css"; // first: it names the cascade layers
import "jali-layout/styles.css";
import { jali } from "./jali";

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} className="app" />);
```

If your page already has a `<main>`, Jali appears inside it as a region named “Panes”. If the workspace is the whole page, pass `landmark: "main"` to `createJali` to make it the main landmark.

### Add the styles and the layer line

Keep the [stylesheet from the example](#run-the-example). It gives the workspace a height and sets the order of CSS layers with `@layer base, jali;`. Import it before `jali-layout/styles.css` so Jali’s theme takes precedence over the reset. See [Theming](../guides/theming.md) for overrides and Tailwind.

Open the app at its base URL, without the saved layout in the address. You should see note 1. Press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to open the command palette.

### Open a pane beside

Replace `src/note.tsx` with this version. The button passes a reference to the next note to `openBeside`.

`note.tsx`

```tsx
import { definePane } from "jali-layout/react";

export const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,

  Component({ params, openBeside }) {
    const next = params.id + 1;
    const openNext = () => openBeside(note({ id: next }));
    return (
      <article className="note">
        <h3>Note {params.id}</h3>
        <button onClick={openNext}>Open note {next}</button>
      </article>
    );
  },
});
```

In a wide window, choose **Open note 2** twice from note 1. The second click highlights the note you already opened. Both clicks point to the same ID, so you still have two notes.

Now open note 3 from note 2. Keep going until a pane folds into a tab. See [how Jali decides what to fold](../learn/fitting.md) and [how panes stay linked](../learn/opening-and-linking.md).

## Fixed panes with Lite

**New in 0.4.0.** [Check your version](upgrading.md).

Use `LiteRoot` for a fixed set of panes that people can resize and switch between. Keep `JaliRoot` if people need to open, close or rearrange panes. [Compare every starting point](choose.md).

[Edit the Lite example in Playground](https://jali.ramizrahman.com/apps/playground/?example=lite). Drag the divider, then switch to History.

Give the parent a height. Match each ID in the starting layout to an entry in `panels` with a title and React content.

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

`LiteProps` sets shared minimum sizes in pixels. `minWidth` defaults to 220 and `minHeight` to 120 including the header. `paneCap` defaults to at least eight visible panes (or the initial pane count if larger), and can be set explicitly to enforce a lower cap. Set `dir="rtl"` to mirror the layout for a right-to-left language.

### Colours

Lite starts with the browser’s own colours, light or dark. Set [Jali’s tokens](../guides/theming.md#set-tokens-by-hand) on any parent to change them. For Jali’s own palette, import `jali-layout/theme.css` too.

```css
.notebook {
  --jali-accent: light-dark(#126559, #6ec9b6);
  --jali-radius: 6px;
}
```

It reads `--jali-text`, `--jali-surface`, `--jali-border`, `--jali-accent`, `--jali-control`, `--jali-radius` and `--jali-font`.

### Keyboard and pointer controls

- Press F6 or Shift+F6 to move between visible panes.
- On a tab, use Left and Right to switch, or Home and End to jump to the first or last tab.
- Drag a divider or focus it and use the arrow keys. Shift takes a larger step. Home and End move to the limits.
- Escape cancels a drag. Enter or a double-click resets a divider.

## Troubleshooting

- **Blank page** — check the height of `html`, `body`, `#root` and the workspace’s parent.
- **Missing styles** — import `app.css` before `jali-layout/styles.css` and remove Vite’s starter styles.
- **Module not found** — check the installed version with `npm ls jali-layout`. [Upgrading](upgrading.md) lists what each version added.

## Next

[Add a local draft and a warning before closing](../guides/tasks.md#try-a-local-draft). You can reuse this app and its stylesheet.

- [API overview](../reference/overview.md): The first ten names to learn, common additions and what to skip on day one.

- [Key concepts](key-concepts.md): Every Jali word in one place, with a picture or an example.

- [The layout tree](../learn/layout-tree.md): Rows, columns, stacks and sizes, live.

- [How a layout fits](../learn/fitting.md): What folds when the window is too small, and what comes back first.
