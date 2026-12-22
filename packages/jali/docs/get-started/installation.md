# Installation

Add Jali to an existing React app and configure styles, TypeScript and server rendering.

## Install

```sh
npm install jali-layout
```

That is the only package. It holds the framework-free core (`jali-layout`), the React parts (`jali-layout/react`), one entry per feature and the styles.

- **React:** 18.2 or later, 18 or 19. React is an optional peer dependency: an app that uses only `jali-layout` (no `jali-layout/react`) needs none.
- **Browsers:** Baseline 2024. Chrome and Edge 123, Firefox 120, Safari 17.5, and Electron 30. The colours are `light-dark()` pairs, the newest CSS Jali needs; older browsers show the panes without their colours.
- **TypeScript:** optional. The types ship in the package. Jali's own code is checked with `strict`.
- **Dependencies:** none at run time.

**Unreleased**. The compact, Lite, vanilla, docks and floats entries require the development branch. They are absent from 0.3.1. [Check your version and prepare for 0.4.0](upgrading.md).

## Add the styles

Import `jali-layout/styles.css` once, and name the order of your CSS cascade layers before it:

```css filename="app.css"
@layer base, jali;
```

Every rule in Jali's styles sits in the `jali` layer. Your resets go in a layer before it. Your own styles go in a later layer, or outside any layer, and win without `!important`. With Tailwind 4 the line is `@layer theme, base, jali, components, utilities;`. If you use [Docks](../learn/docks.md), also import `jali-layout/docks.css`. See [Theming](../guides/theming.md).

Jali fills the box you give it, so that box needs a height. In development, a console warning says so when it has none.

## Vite

Nothing to configure. Import the styles from your entry file, after your own stylesheet that holds the `@layer` line:

```tsx filename="src/main.tsx"
import { createRoot } from "react-dom/client";
import { createJali, row } from "jali-layout";
import { JaliRoot, definePane } from "jali-layout/react";
import "./app.css";
import "jali-layout/styles.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <article>Note {params.id}</article>,
});

const jali = createJali({ panes: [note], layout: row(note({ id: 1 }), note({ id: 2 })) });

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);
```

The [Quickstart](quickstart.md) builds this app step by step.

## Next.js (App Router)

`jali-layout/react` starts with `"use client"`, so its components render inside your server components. The instance itself holds functions, so it can't cross from a server component to a client one. Make it in a client component:

`app/notes/panes.tsx`

```tsx
"use client";
// app/notes/panes.tsx: a client component. The instance is made here, once per render tree, never in a server
// component (it holds functions and can't be passed from server to client).
import { useState } from "react";
import { createJali, memoryLocation, row } from "jali-layout";
import { JaliRoot, definePane } from "jali-layout/react";
import { defaultFeatures } from "jali-layout/features";
import { urlSync } from "jali-layout/url";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <article>Note {params.id}</article>,
});

export function Panes({ search }: { search: string }) {
  const [jali] = useState(() =>
    createJali({
      panes: [note],
      layout: row(note({ id: 1 }), note({ id: 2 })),
      features: [
        ...defaultFeatures(),
        // On the server, the request's address; in the browser, the browser's.
        urlSync(typeof window === "undefined" ? { location: memoryLocation(search) } : {}),
      ],
      // The first render fits this size on both sides, so the HTML matches; <JaliRoot> then measures the real one.
      size: { width: 1280, height: 800 },
    }),
  );
  return <JaliRoot jali={jali} aria-label="Notes" />;
}
```

Then render that component from a page. Pass it the request's search, so the server renders the layout a link names:

`app/notes/page.tsx`

```tsx
// app/notes/page.tsx: a server component. It passes the request's search to the client component, so the server
// renders the layout the link names.
import { Panes } from "./panes";

export default async function NotesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    for (const v of [value].flat()) if (v !== undefined) params.append(key, v);
  return (
    <main style={{ height: "100dvh" }}>
      <Panes search={params.size ? `?${params}` : ""} />
    </main>
  );
}
```

Import the styles from your root layout, after the stylesheet that names the layers:

```tsx filename="app/layout.tsx" nocheck
import "./globals.css"; // starts with @layer base, jali;
import "jali-layout/styles.css";
```

- **One instance per render tree.** `useCreateJali(() => createJali(...))` (from `jali-layout/react`) makes one per request on the server and one per page in the browser, survives React Strict Mode's development remount, and calls `jali.destroy()` when the component really unmounts. A module-level instance in a client file would be shared by every request the server handles.
- **Leaving the route.** `<JaliRoot>` stops the instance's listeners when it unmounts. If you manage the instance with `useState(() => createJali(...))` yourself, don't call `jali.destroy()` directly in an effect's cleanup: in development, Strict Mode runs each cleanup once at mount, and a destroyed instance refuses every call after.

## Server rendering (Next, Astro, Remix)

On a page a server renders, Jali mounts in the browser: wrap `<JaliRoot>` in `<ClientOnly>` from `jali-layout/react`. Jali measures its box to fit its panes (how many fit side by side, which fold into tabs), and a server has no box to measure. The rest of your page is in the server's HTML as usual, and the workspace appears once the page has hydrated.

```tsx nocheck
import { ClientOnly, JaliRoot, useHydrated } from "jali-layout/react";

export function Notes({ jali }: { jali: Jali }) {
  return (
    <>
      {/* The workspace's room until it mounts, so nothing below it jumps. */}
      {useHydrated() ? null : <div style={{ height: 600 }} />}
      <ClientOnly>
        <JaliRoot jali={jali} />
      </ClientOnly>
    </>
  );
}
```

`useHydrated()` is `false` on the server and while the page hydrates, then `true`: use it for anything else that must render the same on both sides. In Next.js, the component that makes the instance is a client component (above); in Astro it is a React island (`client:load`); in Remix and React Router's framework mode, any route component.

### Rendering the workspace on the server too

Jali can also render on the server with `renderToString` or a streaming renderer, and hydrate without a mismatch: the repo's `pnpm pack-check` does exactly that with the packed package. It fits its panes to the size you give it, then again to its real box after hydration. Three things make the server's HTML and the browser's first render agree:

1. **The same inputs on both sides:** the same kinds, layout or presets, and features.
2. **The same address.** On the server, give `urlSync()` the request's search with `memoryLocation(search)`. In the browser, `urlSync()` reads the real address, which holds the same search.
3. **The same size for the first render.** The server has no window, so pass `size`. Pass the same `size` in the browser; `<JaliRoot>` measures the real size after hydration and fits again.

On the server, storage is in memory, and the keys, Back and Forward, theme and saving don't start: `<JaliRoot>` starts them in the browser. A pane's own content renders on the server like any React component, so data it reads must be ready there too.

What the browser kept from an earlier visit is not something the server can know: settings, drafts and other pane state, a curated page's mode, the sizes the person dragged, and the system's dark theme. While it hydrates, `<JaliRoot>` renders what the server rendered, then brings these back as soon as the panes have hydrated. A returning visitor gets no hydration mismatch, and nothing they kept is lost. A page rendered only in the browser (`createRoot`) has them from its first render.

Other frameworks follow the same rules: React Router's framework mode, Remix and Astro's React islands all render a client component that makes the instance.

## Content security policy

Jali runs under `style-src 'self'`: it needs no `'unsafe-inline'` and no nonce. It adds no scripts of its own, and it places panes from script, which the policy allows. [Popped-out windows](../reference/features.md#popout) keep your styles and fonts too.

On a page the server renders, the browser drops the `style` attributes in the HTML, so panes take their places when the page hydrates. Set the height of the workspace's box in a stylesheet, or the policy drops that as well. To show a placeholder until then, use `<ClientOnly>` as above.

## TypeScript: register your instance

Declare your instance once, and the React hooks know its kinds and page:

```ts filename="src/jali.ts"
import { createJali } from "jali-layout";
import { definePane } from "jali-layout/react";

const order = definePane("order", { params: { id: Number }, title: ({ id }) => `Order ${id}`, Component: () => null });

export const jali = createJali({ panes: [order], layout: order({ id: 1 }) });

declare module "jali-layout" {
  interface Register {
    jali: typeof jali;
  }
}
```

Then `useJali().actions.openBeside` takes refs of your kinds only, and `jali.on("open", ({ ref }) => …)` narrows `ref.params` by `ref.kind`.

## Bundle size

We measured production builds of development revision `90ac8a07` with `pnpm size` on 22 December 2026. Sizes exclude React and app code. Each column is rounded independently.

| Entry point | JS (gzip) | CSS (gzip) | Total | What it includes |
| --- | ---: | ---: | ---: | --- |
| `jali-layout/lite` + `lite.css` | 11.8 KiB | 0.7 KiB | **12.5 KiB** | Splits, tabs, keyboard resize and saved sizes |
| `jali-layout/compact` + `compact.css` | 59.5 KiB | 0.4 KiB | **59.8 KiB** | Full core instance and action API with a minimal switcher |
| `jali-layout` + `jali-layout/react` + `base.css` | 93.6 KiB | 6.7 KiB | **100.3 KiB** | Adaptive tiling, tabs, fitting, phone mode, undo, follow, peek, keyboard and a11y |
| + `defaultFeatures()` + `dialogs.css` | 102.6 KiB | 7.4 KiB | **110.0 KiB** | Adds URL sync, command palette (⌘K), Settings, chooser and `data-pressed` |
| Full example with `styles.css` | 113.8 KiB | 8.9 KiB | **122.7 KiB** | Default features, curated page, rename, pop-out windows and example icons |

Import `jali-layout/base.css` (plus only the optional sheets you use, such as `dialogs.css`, `shelf.css`, `page.css` or `docks.css`) instead of `jali-layout/styles.css` when you don't need every stylesheet.

## Linked or in a monorepo

If your app gets Jali through `link:`, `file:` or `workspace:`, or from a symlinked checkout, two things can go wrong:

- **Two copies of React.** Jali finds its own copy of React beside its source, the app bundles two, and hooks fail with "Invalid hook call". With Vite, add `resolve: { dedupe: ["react", "react-dom"] }` to `vite.config.ts`. With webpack, alias `react` and `react-dom` to your app's copy.
- **A stale build.** A linked Jali resolves to its built files in `dist/`, which don't rebuild when its source changes. Rebuild it with `pnpm build:packages` in the Jali repo. Or read its source: with Vite, add the `"source"` condition, `resolve: { conditions: ["source", ...defaultClientConditions] }`. For Vitest, also add `ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } }`. Both defaults come from `vite`.

## Next

- [Quickstart](quickstart.md): Build the smallest app, step by step.

- [Features](../guides/your-app.md#choose-features): Choose what Jali does beyond laying out panes.

- [Troubleshooting](../guides/troubleshooting.md): Fixes for the problems people meet first.
