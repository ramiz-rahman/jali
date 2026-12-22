# Choose a starting point

Pick the smallest part of Jali that does what your app needs, and move up when it needs more.

Start with what people should be able to do. Everything here lays panes out the same way: they fold into tabs when space runs out and come back when it returns.

| People need to… | Use | You write |
| --- | --- | --- |
| Resize a fixed set of panels and switch tabs | [`LiteRoot`](#a-fixed-set-of-panels) | The panels |
| Open and close panes with controls you design | [`CompactRoot`](#your-own-controls) | The panels and the buttons |
| Open, move, resize and close panes themselves | [`JaliRoot`](#the-full-workspace) | The panels |
| Do any of this without React | [`<jali-workspace>`](#without-react) | The panels, the buttons and the styles |

If you aren't sure, use `JaliRoot`. The [quickstart](quickstart.md) does. The others are smaller: [compare their sizes](why-jali.md#what-it-costs).

`LiteRoot`, `CompactRoot` and `<jali-workspace>` are **new in 0.4.0**. [Check your version](upgrading.md).

## A fixed set of panels

`LiteRoot` suits a page whose panels you know in advance, such as an editor beside its preview. It has no `createJali` instance, no links and no opening or closing. [Build one in the quickstart](quickstart.md#fixed-panes-with-lite).

## Your own controls

`CompactRoot` takes the same instance as `JaliRoot`, so [actions](../reference/core/types.md#actions), [`persistLayout()`](../reference/features.md#persistlayout) and [`urlSync()`](../reference/features.md#urlsync) all work. It draws a row of buttons to switch panes, and the panes. Your app draws everything else.

```tsx filename="src/notes.tsx"
import { createJali, row } from "jali-layout";
import { CompactRoot } from "jali-layout/compact";
import "jali-layout/compact.css";

const note = {
  kind: "note",
  params: { id: Number },
  title: ({ id }: { id: number }) => `Note ${id}`,
};
const noteRef = (id: number) => ({ kind: "note", params: { id } });

const jali = createJali({ panes: [note], layout: row(noteRef(1), noteRef(2)) });

export function Notes() {
  return (
    <div style={{ height: "100dvh" }}>
      <CompactRoot jali={jali} label="Notes">
        {(pane) => (
          <article>
            <textarea aria-label={pane.title} />
            <button type="button" onClick={() => jali.actions.openBeside(pane.id, noteRef(3))}>
              Open note 3
            </button>
            <button type="button" onClick={() => jali.actions.close(pane.id)}>
              Close {pane.title}
            </button>
          </article>
        )}
      </CompactRoot>
    </div>
  );
}
```

Pane hooks such as `useTitle` need `JaliRoot`, and so do dividers, menus, dialogs and docks.

## The full workspace

`JaliRoot` adds a header to each pane, dividers to drag, tabs to rearrange and a menu for every action. Turn on only the extras you want with [features](../guides/your-app.md#choose-features): a command palette, docks, floating panes, pop-out windows. [Start with the quickstart](quickstart.md).

## Without React

`defineWorkspaceElement()` registers `<jali-workspace>`, a custom element for plain HTML, Vue, Angular, Svelte or Lit. Give it an instance and a function that returns an element for each pane:

```ts filename="src/main.ts"
import { createJali, row } from "jali-layout";
import { defineWorkspaceElement, type JaliWorkspaceElement } from "jali-layout/vanilla";

defineWorkspaceElement();

const note = {
  kind: "note",
  params: { id: Number },
  title: ({ id }: { id: number }) => `Note ${id}`,
};
const noteRef = (id: number) => ({ kind: "note", params: { id } });

const workspace = document.querySelector<JaliWorkspaceElement>("jali-workspace")!;
workspace.jali = createJali({ panes: [note], layout: row(noteRef(1), noteRef(2)) });
workspace.renderPane = (pane) => {
  const editor = document.createElement("textarea");
  editor.setAttribute("aria-label", pane.title);
  return editor;
};
```

It comes with no styles. The panes are placed inside `.jali-vanilla-desk`, so that needs a height and a position:

```css filename="src/main.css"
jali-workspace {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100dvh;
}
.jali-vanilla-desk {
  position: relative;
}
.jali-vanilla-desk > section {
  position: absolute;
}
```

If you already have the elements, call [`mountWorkspace`](../reference/lite-compact-vanilla.md#mountworkspace) instead. [Field notes](https://jali.ramizrahman.com/apps/data-studio/vanilla.html) is a complete example, with [its source](https://github.com/ramiz-rahman/jali/blob/master/examples/data-studio/src/vanilla.ts).

## Moving up later

- **From Lite to `JaliRoot`:** the same `row`, `column` and `tabs` build the layout. Each panel becomes a [pane kind](../guides/pane-kinds.md). Use a new storage key, because the saved formats differ.
- **From Compact to `JaliRoot`:** keep the instance and swap the root. Each kind needs a `Component`, which [`definePane`](../reference/react.md#definepane) takes.

[Every option of these three](../reference/lite-compact-vanilla.md) is in the reference.
