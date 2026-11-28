# @jali/react

The React half of [`jali-layout`](../jali): an internal workspace package, never published. Apps install `jali-layout` and import `jali-layout/react`; [its README](../jali/README.md) is the guide for them. This one is for working on the package.

## Where things are

- `src/index.ts` is the public surface (`jali-layout/react` re-exports it name by name). `src/internal.ts` adds what the published package needs beyond it: the features and `defaultFeatures`.
- `src/JaliRoot.tsx`: the root, `<JaliView>` and the dialog layer; `src/root/`: the dialogs by name (`Dialogs.tsx`, one close step for each, core's `closeDialog`), the live region (`Announcer.tsx`) and the landmarks' name.
- `src/state/`: the instance in React: its provider, DOM scope and per-instance lifetime (`context.tsx`), Jali's own selectors (`select.ts`), the public hooks (`hooks.ts`), and server rendering and hydration (`ssr.ts`).
- `src/workspace/`: the panes (`Panes.tsx` composes them), their element's measurement, placement, rows that scroll, stacked view, drags and full screen.
- `src/pane/`: a pane's frame, header and menu. `face.tsx` is what stands for a pane wherever it shows (its title, icon, marks and data-* attributes, one read); `frame-context.ts` what the frame gives its header's parts; `content.tsx` is the one place that decides where a pane's content renders (`PaneOutlet`); `actions.ts` is the pane-action model the header and the menu share.
- `src/tabs/`: a pane's tab strip: its tabs, the overflow and folded menus, the underline.
- `src/page/`: the curated page (`definePage`, its contract and its parts).
- `src/shelf/`, `src/peek/`, `src/switcher/`: the shelf, the peek sheet, one pane at a time's switcher.
- `src/dialogs/`, `src/dividers/`, `src/a11y/`, `src/icons/`: the dialogs; dividers; shared keyboard, focus and menu primitives (`Menu`, `useMenu`); icons.
- `src/ui/`: small parts used everywhere: `IconButton` (public) and `Guard`, the boundary around the host's code.
- `src/features/`: the opt-in features (`palette()`, `rename()`, `popOut()`, `pressed()` ...) and the typed map of the parts they render (`feature-parts.ts`).
- `src/dom/`: React's markup as core finds it (`port.ts`, core's `DomPort`), the DOM ids of a pane's parts, the data-* flag, and what the sideways lists share (`scroll.ts`: edge fades, items scrolled out, revealing an item).
- `src/styles/`: one stylesheet per part, all in the `jali` cascade layer (`index.css` is `jali/styles.css`).
- `src/parts.ts`: the catalogue of public parts (classes and data attributes) the docs and tests read.

The rules this package keeps: the core decides and the adapter draws (what imports nothing of React is core's: the tab groups, a pane's host, measuring, pressed and Pop out's window, given React's markup); one React lifetime per instance; nothing in the core holds a dialog or a part the instance doesn't have. The root `ARCHITECTURE.md` and `docs/DECISIONS.md` say why.

## Developing

`vp test run --project react` runs the tests (`tests/`, jsdom). The packages resolve to their source through the `source` condition, never a stale `dist/`.

**Linked or in a monorepo** (`link:`, `file:`, `workspace:` or a symlinked checkout): the package can resolve its own copy of React from beside its source, and the app then bundles two Reacts, which breaks hooks ("Invalid hook call"). With Vite, tell it to use the app's: `resolve: { dedupe: ["react", "react-dom"] }`. With webpack, alias `react` and `react-dom` to the app's copy.
