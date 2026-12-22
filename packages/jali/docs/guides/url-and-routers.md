# Keep the layout in the URL

Share a layout in a link and make Back and Forward work with your router.

Use `urlSync()` to let someone copy a link to the open panes and step through layout changes with Back and Forward. To [remember a layout on this device](tasks.md#save-a-layout-or-a-draft) without changing the URL, use `persistLayout()`.

[Edit the dashboard in Playground](https://jali.ramizrahman.com/apps/playground/?example=dashboard). Download it to test Back, Forward and shared URLs in a full browser tab.

## Turn it on

Add `urlSync()` from `jali-layout/url` to `features`. If you already use `defaultFeatures()`, URL sync is enabled.

`src/jali.ts`

```tsx
import { createJali } from "jali-layout";
import { orderKinds } from "../pane-kinds/orders";
import { presets } from "../presets/layouts";
import { urlSync } from "jali-layout/url";

export const jali = createJali({
  panes: orderKinds,
  presets,
  features: [
    urlSync({
      // "local" (the default): a link carries the layout as designed; sizes the person dragged stay on their device.
      // "link": a link carries every size too, so it reopens exactly as it was sent.
      sizes: "local",
    }),
  ],
  // localStorage keys start "orders-app:". The address keeps dragged sizes, and any link it could not read, here too.
  storage: "orders-app",
});
```

`createJali` reads the address before it returns, so the first render already shows the linked layout. Jali follows Back and Forward while its `<JaliRoot>` is mounted.

For a short link you can write by hand, use `?preset=compare`. This opens the recipient’s saved arrangement for that preset if they have one. To share the arrangement on your screen, copy the full URL instead.

| Incoming link | What opens |
|---|---|
| A layout | The linked panes, fitted to the current window |
| A preset ID alone | The preset, just as if the recipient had selected it |
| Neither | The configured preset or starting layout |
| A damaged layout or an unknown kind | The fallback layout |

For an unreadable layout, Jali saves the original code in storage, announces the problem to screen readers and emits a `toast` event. [Render a notification](../reference/react.md#jalitoasts) so everyone can see what happened.

## What goes in the address

Jali writes only its own search params. Your own params, the path and the hash are left alone. (One exception, for links from before pages had ids: without a `prefix`, `?app=review` and its `arr` are read as a page link and cleared.)

| Param | Holds |
|---|---|
| `l` | The layout. |
| `preset` | The preset the layout came from. A link opens with that preset marked, and Reset layout rebuilds it. |
| `zoom` | The maximised pane, if any. |
| `scroll` | Where each [row that scrolls sideways](layouts.md#rows-that-scroll-sideways) came to rest, when it isn't at its start. |
| `page`, `item`, `tab`, `open` | A curated page: which one, its item, the view in use, and the panes opened from it. Only an instance with a [curated page](../learn/curated-pages.md) reads or writes these; without one, they stay your app's (its pagination, its selected tab). |

The peek is never in the address: a reload, or a link someone opens, shows no peek. A `peek` param from an older link is ignored, and gone from the address at the next change.

A page link writes each opened pane's object (`open`) as its kind and params: `call~slug=demra~t=#12` is a `call` with `slug: "demra"` and `t: 12`. You don't write this yourself: Jali writes it, and **Copy link** copies it.

Jali never writes an address it couldn't read back. A link holds at most 256 nodes of layout, 128 levels deep, and a curated page's link at most 32 opened panes; Jali's own params are at most a million characters. An action that would pass one of these is refused (`"blocked"`) and nothing changes. A layout your app starts with that is already larger still opens, but its address isn't written until it fits (development says so once). These limits are the reader's and the writer's alike: every address Jali writes reopens as it was.

Deliberate changes (opening, closing, moving, choosing a preset) add a history entry. A detail following a list replaces the entry, so Back skips the rows passed through. A divider drag replaces it once the drag settles.

Each action makes one history write, after it lands: an action held for an answer (`beforeClose`, "Discard unsaved changes?") writes nothing until it does, and nothing if it doesn't. During a drag, edge scrolling included, nothing is written; the address is written once when it ends. Replaces are written at most every 250 ms, the latest winning, because browsers refuse more than about 100 history writes in 10 seconds (Safari throws). A write the browser refuses anyway is dropped: the address lags until the next one, and the action still happens.

## What a link brings back, and what it doesn't

A link reopens the same panes, showing the same objects, in the same arrangement. Some things are the reader's, not the sender's:

| | Comes from the link | Stays the reader's |
|---|---|---|
| Panes, their objects and the tree | Yes | |
| The maximised pane, the preset | Yes | |
| The peek | | Closed: never in a link |
| Sizes the sender dragged | Only with `sizes: "link"` | With `"local"` (the default), the reader's own |
| How the layout fits | | Refitted to the reader's window: panes may fold |
| A curated page's mode (Single view, Split view) and split layout | | Yes: the reader's own, from their device |
| A curated page's item and view, when the link leaves them out | | The reader's last, else `firstItem` and `home` |
| Params a kind keeps out of links (`appOnly`, `link: false`) | Never written | Your app sets them again |

**Copy link** (in ⌘K, and `copyLink(jali)` from `jali-layout`) copies the address as Jali writes it, so it follows these rules already.

## Sizes: "local" or "link"

`sizes` says what a link carries about the sizes a person dragged.

- **`"local"`** (the default): the address holds the layout as designed, without the sizes the person dragged. Those sizes are kept on their device instead, keyed by the layout's shape. Their own reloads and Back and Forward keep their sizes. A colleague opening the link sees the designed proportions.
- **`"link"`**: the address holds every size, so a link reopens exactly as it was sent.

Choose `"local"` when a link means "look at this": the sender's proportions are rarely right on the reader's screen. Choose `"link"` when the arrangement itself is the work, and a colleague should see it to the pixel.

With `"local"`, sizes are kept in `storage`, for the last 12 layouts. Only sizes are read back from there, and only values a size can hold; if what is kept would make the layout invalid, the link opens as it is.

## Two instances in one address

`prefix` names one instance's params apart from another's. `urlSync({ prefix: "n." })` writes `n.l`, `n.zoom` and so on. See [Two instances on one page](your-app.md#two-instances-on-one-page).

## With a router

By default `urlSync()` uses the browser's history. An app with a router should let the router own the address, so its guards, scroll restoration and typed search params keep working. Pass `urlSync({ location })`: a port of four functions.

```ts nocheck
interface LocationPort {
  search(): string;                                         // "?a=1" or ""
  href(): string;                                           // the whole address, for "Copy link"
  navigate(search: string, mode: "push" | "replace"): void; // same path, this search string
  subscribe(fn: () => void): () => void;                    // the address changed, not by navigate
}
```

`subscribe` must report only changes Jali did not make: Back, Forward, a router link. Most routers report every navigation, Jali's own included, so `routerLocation()` from `jali-layout/url` wraps your router's `search`, `navigate` and `listen` hooks and skips only the one write Jali is waiting for (clearing that wait on any other navigation so a blocked or replaced write never hides a later visit).

Pass the router's location to `urlSync` when you call `createJali`, so the first render already shows the linked layout.

An instance made in a component is made during a render, when no router may navigate. `routerLocation()` waits until `<JaliRoot>` has mounted to write the address.

> **Warning: Check these against your router's version.** The Next.js hook is tested with Next.js 16. The React Router 7 and TanStack Router 1 adapters are written against their public APIs and are not compiled here.

### React Router

With a data router (`createBrowserRouter`), the router object can read, navigate and subscribe outside components:

```ts nocheck
import { createBrowserRouter } from "react-router";
import { routerLocation, urlSync } from "jali-layout/url";

export const router = createBrowserRouter(routes);

const location = routerLocation({
  search: () => router.state.location.search,
  navigate: (search, replace) => {
    const { pathname, hash } = router.state.location;
    void router.navigate({ pathname, search, hash }, { replace });
  },
  listen: (onChange) => router.subscribe(() => onChange()),
});

export const jali = createJali({ panes, presets, features: [urlSync({ location })] });
```

`router.subscribe` calls back on every router state change, including loaders finishing. `routerLocation` only passes on a change of the search string.

### TanStack Router

TanStack Router keeps its history object public. Writing through it keeps the router in step:

```ts nocheck
import { createRouter } from "@tanstack/react-router";
import { routerLocation, urlSync } from "jali-layout/url";

export const router = createRouter({ routeTree });

const location = routerLocation({
  search: () => router.history.location.search,
  navigate: (search, replace) => {
    const { pathname, hash } = router.history.location;
    const to = `${pathname}${search}${hash}`;
    if (replace) router.history.replace(to);
    else router.history.push(to);
  },
  listen: (onChange) => router.history.subscribe(() => onChange()),
});

export const jali = createJali({ panes, presets, features: [urlSync({ location })] });
```

If a route validates its search params, let unknown keys through: Jali's keys (`l`, `preset`, `zoom`, `scroll`, and the page keys, with `peek` from older links) are not in your schema.

### Next.js App Router

Next.js follows the browser's own `pushState` and `replaceState`, so a layout change needs no request to your server. This hook gives `urlSync()` the address as Next.js has it:

`use-next-location.ts`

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

Call it in the client component that makes the instance, and pass what it returns: `urlSync({ location })`. That component needs `<Suspense>` around it. [Installation](../get-started/installation.md#next-js-app-router) has the whole page.

## In tests and dialogs

`urlSync({ location: memoryLocation() })` is an address that lives in memory. Use it in tests, on the server, and for panes in a dialog that must not touch the page's address. See [Test your layouts](testing.md).

## When the route goes away

If the instance belongs to one route, and your app drops it for good when the person leaves that route (outside React, or in a router's loader cache), call `jali.destroy()`. It cancels every pending question, timer and listener. Inside React, `<JaliRoot>` stops the listeners on unmount, so an instance made in a component needs nothing more.

## Next

- [Unsaved work and pane state](unsaved-work-and-pane-state.md): Back and Forward ask before losing work too.
- [Two instances on one page](your-app.md#two-instances-on-one-page)
