# Troubleshooting

Find the cause of a blank layout, a broken link or a shortcut that does nothing.

Start with the symptom you see. If an import fails, [check your installed version](../get-started/upgrading.md) first. For browser support and bundle size, see [Why Jali](../get-started/why-jali.md).

## Nothing shows, or every pane is collapsed

If you see `Jali J103` in development, the pane container measures zero pixels high. Inspect the height of `<JaliRoot>` or the element around `<JaliView />` in your browser’s developer tools.

- **Full window** — Set `height: 100dvh` on the container.
- **Percentage height** — Set `height: 100%` on the container and give every ancestor up to `html` a height, including `body` and `#root`.
- **Grid or flex** — Give the cell containing Jali a definite height.

See the CSS in the [Quickstart](../get-started/quickstart.md) or [Build your own chrome](your-app.md#build-your-own-chrome).

[Inspect a working split in Playground](https://jali.ramizrahman.com/apps/playground/?example=split). Compare the height of `#root` in `app.css` with your own container.

## "Invalid hook call"

Check that hooks run at the top level of a React component or custom hook. If the error appeared after linking a local checkout, check whether Jali and your app resolve React to different copies.

In Vite, add `resolve: { dedupe: ["react", "react-dom"] }`. In webpack, alias both packages to your app’s copies. See [linked installations and monorepos](../get-started/installation.md#linked-or-in-a-monorepo).

## Jali's styles are missing, or win over mine

**Why:** the CSS cascade layers are in the wrong order, or `jali-layout/styles.css` isn't imported.

**Fix:** import `jali-layout/styles.css` once, and name the layer order before any of your styles: `@layer base, jali;` (with Tailwind 4, `@layer theme, base, jali, components, utilities;`). Styles in a later layer, or in no layer, win without `!important`. See [Theming](theming.md).

## ⌘K does nothing

**Why:** the palette is a feature, and it isn't on.

**Fix:** add `palette()` from `jali-layout/palette` to `features`, or use `defaultFeatures()`. If your app has its own command menu, leave it out on purpose and list Jali's commands with `listCommands(jali)`.

## The address doesn't change, and links don't reopen the layout

**Why:** the address is the `urlSync()` feature, and it isn't on.

**Fix:** add `urlSync()` from `jali-layout/url` to `features` (it is in `defaultFeatures()`). With a router, pass `urlSync({ location })`: see [Keep the layout in the URL](url-and-routers.md).

## An action returns `{ ok: false, reason: "unavailable" }`

**Why:** something it needs isn't there:

- **Its feature.** `jali.dialogs.openPalette()` needs `palette()`, `openSettings()` needs `settings()`, `choose()` needs `chooser()`, and `startRename()` needs `rename()`.
- **A launcher**, for Split and New tab.
- **A curated page.**
- **Room.** A phone shows one pane at a time.

**Fix:** add what's missing. Every refusal reason is listed under [`RefusalReason`](../reference/core/types.md#refusalreason).

## Jali's keys don't work inside my pane

**Why:** your content stops every key from bubbling (`stopPropagation` on a container), so F6, ⌘K and Jali's commands never reach Jali.

**Fix:** call `event.preventDefault()` only on the keys your content handles, and let the rest bubble. An editor that needs every key marks itself `data-pane-keys="content"`. See [Commands and keys](commands-and-keys.md#content-first).

## With two instances, keys act on the wrong one

**Fix:** give each `keyboard: { scope: "local" }`, its own `id` and `label`, and a `prefix` for one of their `urlSync()`. See [Two instances on one page](your-app.md#two-instances-on-one-page).

## Every pane is folded into tabs in my tests

**Why:** jsdom lays nothing out, so a rendered root measures 0 by 0.

**Fix:** test rules without rendering, with `createTestJali` (1440 by 900 by default). When you do render, give the root element a `clientWidth` and `clientHeight`. See [Test your layouts](testing.md).

## A linked Jali doesn't pick up my changes

**Why:** a linked package resolves to its built `dist/`, which doesn't rebuild when its source changes.

**Fix:** rebuild it, or resolve its source with the `"source"` condition. See [Installation](../get-started/installation.md#linked-or-in-a-monorepo).

## A hydration mismatch after server rendering

**Why:** the server's first render and the browser's differ: another address, another size, or other inputs.

**Fix:** mount Jali in the browser only, in `<ClientOnly>` ([Server rendering](../get-started/installation.md#server-rendering-next-astro-remix)). To render it on the server too, give the server `urlSync({ location: memoryLocation(search) })` with the request's search, pass the same `size` on both sides, and make the instance from the same kinds and layout. See [Rendering the workspace on the server too](../get-started/installation.md#rendering-the-workspace-on-the-server-too).

## `createJali` throws "no layout to start from can be shown"

**Why:** it was given no `layout`, no `presets` and no `page`, or none of them can be shown: a ref of a kind not in `panes`, or a param its kind can't read. The first reason follows the colon.

**Fix:** pass a starting `layout` (or `presets`), made with your kinds' own calls (`order({ id: 7 })`).

## Development warnings

In development, Jali warns once for each mistake it can catch early. A production build (`NODE_ENV=production`) drops these checks and their words.

Each message starts with a code and ends with a link to it here: `Jali J103: the panes measure 0 pixels high, … (…/guides/troubleshooting#j103)`. A code never changes meaning, so you can search for it.

### Options Jali doesn't know

`createJali`, `definePane`, `definePage` and `<Activity>` warn for each option they don't know (and `createJali` for each renamed message), so an options object built at run time can't silently fall back to defaults. Each starts `Jali J001: <function> has no option "<name>"` (<span id="j001">J001</span>; a renamed message is <span id="j002">J002</span>), and ends with where the option went, or `, and ignores it` for any other unknown option:

| Option given | Warning ends with |
|---|---|
| `createJali({ keys })` | `keys moved to keyboard.scope ("page", or "local" for "scoped")` |
| `createJali({ keymap })` | `keymap moved to keyboard.keymap` |
| `createJali({ keyPrefix })` | `keyPrefix moved to keyboard.prefix` |
| `createJali({ reservedKeys })` | `reservedKeys moved to keyboard.reserved` |
| `createJali({ keymapOptions })` | `keymapOptions moved to keyboard (keyboard.platform, keyboard.onInvalid, keyboard.words)` |
| `createJali({ palette })` | `palette is a feature: features: [palette()] from "jali-layout/palette" (leave it out for palette: false)` |
| `createJali({ rename })` | `rename is a feature: features: [rename({ can, run })] from "jali-layout/rename"` |
| `createJali({ url })`, not a writer | `url is a feature: features: [urlSync({ location, prefix, sizes })] from "jali-layout/url" (url takes only a writer of your own)` |
| `definePane({ minWidth })`, `maxWidth`, `comfortableWidth` | `minWidth moved to width: { min }` (and `{ max }`, `{ comfortable }`) |
| `definePane({ minHeight })`, `maxHeight`, `comfortableHeight` | `minHeight moved to height: { min }` (and `{ max }`, `{ comfortable }`) |
| `createJali({ messages: { workspace } })` | `moved to messages.panes` |
| `createJali({ messages: { announcements: { singleOn } } })`, `singleOff`, `notInvestigating` | `moved to messages.announcements.onePaneOn` (and `onePaneOff`, `nothingOpened`) |
| `createJali({ messages: { page: { investigation } } })`, `investigating` | `moved to messages.page.openedLabel` (and `openedCount`) |
| `<Activity a>` (a prop: `Jali J001: Activity has no prop "a"`) | `a is activity (<Activity activity={…} />)` |

### Other warnings

| Code | Says | What to do |
|---|---|---|
| <span id="j003">J003</span> | `kind "…": width.min … is left out` | A kind's sizes contradict each other (a `min` above its `max`): fix the kind's `width` or `height` |
| <span id="j004">J004</span> | `kind "…" is defined twice` | Each kind name once in `panes` |
| <span id="j005">J005</span> | `keyboard.scope is "page" or "local"` | Pass one of the two |
| <span id="j006">J006</span> | `two presets have the id` | Give each preset its own `id` |
| <span id="j007">J007</span> | `there is no preset` | `preset` must name one of `presets` |
| <span id="j008">J008</span> | `pane … failed` | A pane's component threw; pass `onPaneError` to report it |
| <span id="j009">J009</span> | `"…" never moves anything, but moved panes` | A bug in Jali: report it, with the layout and the action |
| <span id="j010">J010</span> | `the layout given can't be shown` | The reason follows it; the instance opens on a preset or its page instead |
| <span id="j011">J011</span> | `the layout is one a link can't reopen` | The starting layout is past a link's limits (see [URL and routers](url-and-routers.md)); the address is left as it was |
| <span id="j012">J012</span> | `the browser refused a history write` | Too many writes too fast; the address catches up at the next one |
| <span id="j013">J013</span> | `the key "…" for … is ignored` | A binding in `keyboard.keymap` that can't be parsed or is taken; pass `keyboard.onInvalid` to handle these yourself |
| <span id="j014">J014</span> | `settings.… is …, not …; using …` | A value in `createJali({ settings })` that the setting can't take (for instance `paneCap` outside 1–64); pass a valid value |
| <span id="j015">J015</span> | `pane "…" has linkedTo: "…", and no pane has that id` | Give the list pane that `id`, or link to the one it has: `pane(orders(), { id: "orders" })`, then `linkedTo: "orders"`. `follows: true` needs a `linkedTo` too |
| <span id="j101">J101</span> | `this page has no parts to render it` | Make the page with `definePage` from `jali-layout/page` |
| <span id="j102">J102</span> | `usePane(…) is called in a pane of kind` | Call `usePane(kind)` with the kind of the pane it renders in, or `usePane()` |
| <span id="j103">J103</span> | `the panes measure 0 pixels high` | Give `<JaliRoot>` (or what holds `<JaliView />`) a height; see [Nothing shows](#nothing-shows-or-every-pane-is-collapsed) |
| <span id="j104">J104</span> | `two Jali roots on this page share the id` | Give each instance its own `createJali({ id })` |
| <span id="j105">J105</span> | `a useDerived value changed when only a drag's pointer moved` | For adapter code: a `useDerived` must not read `dnd` |
| <span id="j106">J106</span> | `two instances on this page are both named` | Give each its own `label` (or `aria-label`) |
| <span id="j107">J107</span> | `Header chrome went from … to … at … wide right after docks gave it room` | A curated page's `Header` got shorter as soon as docks made room for it, as one sized in script does (a `ResizeObserver` that adds or removes rows). Docks keep the roomier arrangement until the page changes, so the page settles, but they don't fit it exactly. Let its height follow from CSS at a given width (wrapping or container queries) |
| <span id="j108">J108</span> | `docks have no styles, so the panes collapse` | Import `jali-layout/docks.css` beside `jali-layout/styles.css` (or `jali-layout/base.css`). Docks are optional, so their styles are a file of their own |
