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

Make the workspace in a client component. It holds functions, so a server component can't pass it down:

`app/notes/panes.tsx`

```tsx
"use client";
// app/notes/panes.tsx: a client component. The instance holds functions, so a server component can't make it.
import { createJali, row } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { JaliRoot, definePane, useCreateJali } from "jali-layout/react";
import { urlSync } from "jali-layout/url";
import { useNextLocation } from "./use-next-location";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <article>Note {params.id}</article>,
});

export function Panes() {
  const location = useNextLocation();
  const jali = useCreateJali(() =>
    createJali({
      panes: [note],
      layout: row(note({ id: 1 }), note({ id: 2 })),
      features: [...defaultFeatures(), urlSync({ location })],
      // The first render fits this size on the server and in the browser. <JaliRoot> then measures the real one.
      size: { width: 1280, height: 800 },
    }),
  );
  return <JaliRoot jali={jali} aria-label="Notes" />;
}
```

Next.js manages the address, so `urlSync()` takes its location from this hook. A `<Link>` to a saved layout opens it, and opening a pane adds a history entry without a request to your server:

`app/notes/use-next-location.ts`

```tsx
"use client";
// app/notes/use-next-location.ts
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { routerLocation } from "jali-layout/url";

/** The address as Next.js has it, for `urlSync({ location })`: a link changes the layout, and the layout the address. */
export function useNextLocation() {
  const params = useSearchParams();
  const search = params.size ? `?${params}` : "";
  const [{ address, location }] = useState(() => {
    const address = { search, changed: () => {} };
    const location = routerLocation({
      search: () => address.search,
      navigate(next, replace) {
        address.search = next;
        // Next.js follows the browser's own history calls, and makes no request for them.
        const url = window.location.pathname + next + window.location.hash;
        if (replace) window.history.replaceState(null, "", url);
        else window.history.pushState(null, "", url);
      },
      listen(changed) {
        address.changed = changed;
        return () => void (address.changed = () => {});
      },
    });
    return { address, location };
  });
  useEffect(() => {
    address.search = search;
    address.changed();
  }, [address, search]);
  return location;
}
```

Render it from a page, inside `<Suspense>`. Next.js requires that around a component that reads the address, with or without Cache Components:

`app/notes/page.tsx`

```tsx
// app/notes/page.tsx
import { Suspense } from "react";
import { Panes } from "./panes";

export default function NotesPage() {
  return (
    <main style={{ height: "100dvh" }}>
      <Suspense>
        <Panes />
      </Suspense>
    </main>
  );
}
```

Import the styles from your root layout, after the stylesheet that names the layers:

```tsx filename="app/layout.tsx" nocheck
import "./globals.css"; // starts with @layer base, jali;
import "jali-layout/styles.css";
```

- **One instance per render tree.** `useCreateJali()` makes one per request on the server and one per page in the browser. A module-level instance in a client file would be shared by every request the server handles.
- **Leaving the route.** `useCreateJali()` keeps the instance while Next.js hides the route, and destroys it once the component is really gone. Don't call `jali.destroy()` in an effect's cleanup yourself: React runs cleanups when it hides a component too, and in development when it mounts one.
- **What the server sends.** Next.js prerenders this page, so its HTML holds the `<Suspense>` fallback and the panes appear in the browser. A page rendered for each request has the panes in its HTML too, laid out for `size`.

## Server rendering (Next, Astro, Remix)

On a page a server renders, Jali mounts in the browser: wrap `<JaliRoot>` in `<ClientOnly>` from `jali-layout/react`. Jali measures its box to fit its panes (how many fit side by side, which fold into tabs), and a server has no box to measure. The rest of your page is in the server's HTML as usual, and the workspace appears once the page has hydrated.

```tsx nocheck
import { ClientOnly, JaliRoot } from "jali-layout/react";

export function Notes({ jali }: { jali: Jali }) {
  return (
    // The box has its height from the start, so nothing below it jumps.
    <div style={{ height: 600 }}>
      <ClientOnly>
        <JaliRoot jali={jali} />
      </ClientOnly>
    </div>
  );
}
```

`useHydrated()` is `false` on the server and while the page hydrates, then `true`: use it for anything else that must render the same on both sides. In Next.js, use the client component above. In Astro it is a React island (`client:load`); in Remix and React Router's framework mode, any route component.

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
