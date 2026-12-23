# Docks

Keep tools such as an inspector or a console open when you switch layouts.

**New in 0.4.0.** [Check your version](../get-started/upgrading.md).

An inspector or a console may need to stay open while someone switches presets. Keep it outside the [layout tree](../get-started/key-concepts.md#layout-tree) so it stays in place and shared links leave it out.

**Docks** are panes of the same [kinds](../get-started/key-concepts.md#kind) (`definePane`) that sit outside the layout tree at Jali's edges (`left`, `right`, `top`, `bottom`), floating over the layout (`float`), or popped out into their own window (`out` with `popOut()`).

*Live demo on the site: Tickets and the ticket beside it are tiled panes; Assistant, Inspector and Console are docks, with a tinted header and a button that shows where each one sits. Move, float or resize a dock and Console logs it. Switch presets or click Reset: the panes rearrange and the docks stay put.*

## Declaring docks

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=docks). Open the review, then move Comments to another edge.

Import `docks` and `dock` from `jali-layout/docks`, and import `jali-layout/docks.css` beside `jali-layout/styles.css` (or `jali-layout/base.css`). An app that never imports `jali-layout/docks` ships none of its code, messages or styles.

```tsx
import { createJali, row } from "jali-layout";
import { dock, docks } from "jali-layout/docks";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";
import "jali-layout/docks.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <article>Note {params.id}</article>,
});

const assistant = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  width: { min: 240, comfortable: 320 },
  Component: () => <section>Ask anything…</section>,
});

export const jali = createJali({
  panes: [note, assistant],
  layout: row(note({ id: 1 }), note({ id: 2 })),
  features: [
    docks([
      dock("assistant", assistant({}), {
        at: "right",
        open: true,
        places: ["left", "right", "bottom", "float"],
        size: {
          width: { min: 240, default: 320, max: 0.45 },
          height: { min: 200, default: 280, max: 0.5 },
        },
      }),
    ]),
  ],
});

export function App() {
  return <JaliRoot jali={jali} />;
}
```

`open: true` shows the dock the first time. Without it, a dock waits until someone opens it from ⌘K or a button of yours. After that Jali remembers what each person chose.

A dock's pane is built from one of your normal pane kinds, so `useTitle`, `useUnsaved`, `useActivity`, `usePaneState`, `usePaused` and `<PaneHeaderActions>` all work inside it. Opening a link from a dock (`openBeside`) places the new pane into the layout tree rather than splitting the dock.

`size` sets each axis on its own. At the left or right a dock takes its `width`, at the top or bottom its `height`, and floating it takes both, so a dock the person widened at the right doesn't come back that tall at the bottom. In `min`, `default` and `max`, a number in `(0, 1]` is a share of Jali's room on that axis and a number over `1` is CSS pixels. What you leave out comes from the kind's `width` or `height`, and `max` is half the room.

## Places, corners and shared-edge tabs

Each dock lists the places the person may move it to with `places` (default `["left", "right", "top", "bottom", "float", "out"]`) and chooses its starting place with `at` (default: the first allowed place in `places` other than `"out"`, so `"left"` when `places` is omitted, or `"right"` when `places` only allows `"out"`).

- **Corners:** side docks (`left`, `right`) always run Jali's full height and own the corners. Top and bottom docks sit between them.
- **Shared edges:** when two or more open docks occupy the same edge, they share that edge's slot as a tab strip (`role="tablist"` with roving arrow keys).
- **Floating (`"float"`):** a floating dock sits over the layout and can be dragged freely by its header. At most one dock floats at a time: floating a second returns the first to its edge.
- **Pop-out (`"out"`):** with `"out"` in `places` and [`popOut()`](../reference/features.md#popout) in `features`, the person can move the dock to a window of its own. Closing that window returns the dock to its edge.
- **Moving:** each dock's header offers a position menu for its allowed `places`, and every dock registers ⌘K commands (`Toggle …`, `Move … to the right`, `Float …`, `Pop out …`).

## The work wins

Docks yield to the tiled panes in the layout tree as Jali narrows:

1. **Docks shrink first**, each down to its minimum on the axis it takes room from: `size.width.min` at the left or right, `size.height.min` at the top or bottom (or its kind's `width.min` / `height.min`).
2. **Docks float next**, before any tiled pane folds into a tab. The dock's chosen `at` edge is remembered while `place` reports `"float"`.
3. **Layout panes fold** only after open docks have moved out of the way.
4. **One pane at a time (`phone.below`):** below the phone threshold, open docks appear as a sheet over the active pane with a scrim; Escape or tapping the scrim closes the sheet.

As the window widens, the order reverses: layout panes unfold first, and docks return from floating to their chosen edges once room comes back.

## Layout independence and personal storage

Docks live outside the layout tree:

- Switching presets, calling `jali.actions.resetLayout()`, or loading a shared URL leaves open docks untouched, and dock changes never fire the `layout` event or write to the URL.
- Each person's open state, chosen place and dragged sizes persist through `createJali`'s `storage` port (on their device unless you pass one of your own), and any `usePaneState` values inside a dock survive reloads alongside them.
- Closing a dock that reports unsaved work (`useUnsaved`) asks `beforeClose` and "Discard unsaved changes?" just like a layout pane.
- Open docks participate in Jali's F6 cycle, directional focus, maximise (`toggleZoom`) and full screen (`toggleFullScreen`).

## Controlling docks from your app

Read and control docks through `jali.docks` and subscribe to changes with `jali.on("dock", ...)`:

```ts
import type { Jali } from "jali-layout";

declare const jali: Jali;

jali.docks.toggle("assistant");
jali.docks.move("assistant", "bottom");
jali.docks.resize("assistant", { height: 360 });

const current = jali.docks.get("assistant");
// { id: "assistant", open: true, at: "bottom", place: "bottom", size: { width: 320, height: 360 }, floating: false }

const off = jali.on("dock", (event) => {
  console.log(event.id, event.open, event.at);
});
void current;
void off;
```

For a button of your own, `useDock(id)` gives the dock as it is now and re-renders when it changes. Use it inside `<JaliRoot>`:

```tsx
import { useDock } from "jali-layout/docks";
import { useJali } from "jali-layout/react";

export function AssistantButton() {
  const jali = useJali();
  const dock = useDock("assistant");
  return (
    <button
      type="button"
      aria-pressed={!!dock?.open}
      onClick={() => jali.docks.toggle("assistant")}
    >
      Assistant
    </button>
  );
}
```

Without `docks()` in `features`, `jali.docks.list()` returns `[]` and mutating calls return `{ ok: false, reason: "unavailable" }`. See [Features reference](../reference/features.md#docks) and [JaliDocks](../reference/core/types.md#jalidocks).

## Flush app frames with `inset`

By default, Jali leaves `gap` pixels (6px) around its outer edges as `--jali-inset`. When Jali sits inside an app frame whose outer border should sit flush with edge docks and panes, pass `inset: 0` to `createJali`:

```ts
import { createJali, row } from "jali-layout";
import { definePane } from "jali-layout/react";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: () => null,
});

export const jali = createJali({
  panes: [note],
  layout: row(note({ id: 1 }), note({ id: 2 })),
  gap: 6,
  inset: 0,
});
```

`--jali-gap` still controls the space between panes and between docks and the layout, while `--jali-inset` reflects `inset`.

> **Note: See it in a full app.** The [Data Studio example](../examples/data-studio.md) wires **Scratchpad** and **Diagram** docks into its top bar using `useDock`, `jali.docks.toggle` and `jali-layout/docks.css`.
