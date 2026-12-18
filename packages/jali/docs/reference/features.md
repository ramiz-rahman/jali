# Features

What an instance does beyond laying out panes, each a value from its own entry, so an app ships only what it uses.

**Unreleased** — the docks and Lite entries and the outer `inset` option require the development branch.

An instance lays out panes, fits them, focuses, undoes and follows on its own. Everything else is a feature: a value you pass in `createJali({ features })`, imported from its own entry. An app that never imports `jali-layout/palette` ships no palette, its words included.

```ts
import { createJali } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { rename } from "jali-layout/rename";
import { saveName } from "./names";

const jali = createJali({ panes, layout, features: [...defaultFeatures(), rename({ run: ({ ref }, text) => saveName(ref, text) })] });
```

A feature given again takes the earlier one's place, so `[...defaultFeatures(), urlSync({ location })]` keeps the defaults with the address in a router's hands.

## The features

### defaultFeatures

*function*, from `jali-layout/features`

```ts
defaultFeatures(): Feature[]
```

Jali's usual set, in one call: the address (`urlSync()`), ⌘K (`palette()`), Settings (`settings()`), the chooser (`chooser()`) and `data-pressed` (`pressed()`). Rename and Pop out need your app's say, so they are not in it.

### urlSync

*function*, from `jali-layout/url`

```ts
urlSync(options?: { location?: LocationPort; prefix?: string; sizes?: LinkSizes }): Feature
```

The layout lives in the address: a link reopens it, Back and Forward step through it, and a reload keeps it. Without it, the instance leaves the address alone. Framework-free. Outside a browser, with no `location`, it does nothing, so the same instance renders on a server.

**Parameters**

- **`location`** (`LocationPort`): A router's address, or `memoryLocation()` in tests. See [The address and routers](../guides/url-and-routers.md).

- **`prefix`** (`string`): Names this instance's params apart from another's on one address (`"n."` writes `n.l`).

- **`sizes`** (`"local" | "link"`): What a link says about sizes: the layout as designed, with dragged sizes kept on this device, or every size.

### routerLocation

*function*, from `jali-layout/url`

```ts
routerLocation(router: RouterHooks): LocationPort
```

Wrap a client-side router's `search`, `navigate` and `listen` hooks as a [`LocationPort`](core/types.md#locationport) for `urlSync({ location })`. Skips only Jali's own pending write coming back through the router, while clearing that wait on any other navigation so a blocked or replaced write never hides a later visit. Framework-free.

### persistLayout

*function*, from `jali-layout/persist`

```ts
persistLayout(options?: PersistLayoutOptions): Feature
```

Keep the layout on this device in the instance's `storage` across reloads and preset switches, without putting the layout in the address. For preset-based apps, each preset remembers how the person left it and **Reset layout** restores its design. When `urlSync()` is also enabled and the address carries a layout, the address wins on load. Framework-free.

**Parameters**

- **`key`** (`string`): Storage key under the instance's `storage` prefix.

### palette

*function*, from `jali-layout/palette`

```ts
palette(): Feature
```

Jali's command palette, on ⌘K (`keyboard.prefix`). Leave it out when your app's own command menu lists Jali's commands ([`listCommands`](core.md#listcommands)): the key is then yours, unless `keyboard.keymap` binds `"palette.toggle"`, and `jali.dialogs.openPalette()` is refused as `"unavailable"`.

### settings

*function*, from `jali-layout/settings`

```ts
settings(): Feature
```

The settings panel (theme, centre drop, pane cap, the keys) and **Open settings** in ⌘K. `<JaliRoot settingsExtra>` adds your own fieldsets to it. Without it, `jali.dialogs.openSettings()` is refused as `"unavailable"`.

### chooser

*function*, from `jali-layout/chooser`

```ts
chooser(): Feature
```

The chooser: **Add to tabs of…** (⌘K ⌘G) and `jali.dialogs.choose`, an item your command asks of the person. Without it, `choose` is refused as `"unavailable"`.

### rename

*function*, from `jali-layout/rename`

```ts
rename(options: Rename): Feature
```

Renaming a pane in place: double-click or F2 on a tab, or on a lone pane's title, opens a field there, and **Rename pane** is in ⌘K and the tab's menu. `run(pane, text)` saves the name in your app, which then shows it (`useTitle`); return `false`, throw or reject to keep the field open. `can(pane)` says which panes may be renamed (default: all). See [`Rename`](core/types.md#rename).

### floats

*function*, from `jali-layout/floats`

```ts
floats(): Feature
```

In development, add `floats()` to the features of a free layout and import `jali-layout/floats.css`. Select **Float** on a pane, leaving at least one tile in place. The other panes expand into its slot. Drag **Move** or **Resize**, or focus either button and use the arrows. Hold Shift for one pixel. Press Escape to cancel a drag. Drag **Move** to a workspace edge or activate **Dock** to return the pane. A tab lifted from a stack returns beside its group.

The layout stores each rectangle. Use `urlSync()` for shared links and Back, or `persistLayout()` for local preferences. Narrow screens show the active floating pane as a sheet. Try [Review desk](https://jali.ramizrahman.com/apps/data-studio/agents.html).

### popOut

*function*, from `jali-layout/pop-out`

```ts
popOut(): Feature
```

Each pane can open in its own window. In the development version, the first uses always-on-top Document Picture-in-Picture where available. Additional panes and browsers without that API use ordinary popups. It adds a Pop out button to the header (before Close), Pop out to the pane's and the tab's menu, and **Pop out pane** (`pane.pop_out`) to ⌘K, with no key until you bind one. A kind or the instance can still turn it off (`allow: { popOut: false }`).

Windows close when the page reloads, its `<JaliRoot>` unmounts, you call `destroy()`, or another instance takes the root. Reload restores the layout in the main page. Opening another popup requires a fresh user gesture. The pane's content moves into the window whole, so its own state, subscriptions and DOM survive the trip there and back (iframes and media reload when moved). Jali's keys work in the window, and it keeps the instance's theme, `--jali-*` tokens, direction and the page's zoom while it is open; its root has `[data-jali]`. A request the browser refuses (no gesture, another window in the way) does nothing. The pane keeps its place, saying "Popped out into its own window" with Bring back; closing the window brings it back too.

The browser's rules apply: Chrome keeps one Picture-in-Picture window at a time across all its tabs, so opening another closes this one and the pane comes back; on macOS it doesn't appear over an app in full screen. An instance that hydrated a server's HTML renders the content again in the window, so its own state starts again there.

### pressed

*function*, from `jali-layout/pressed`

```ts
pressed(): Feature
```

`data-pressed` on Jali's controls while they are held, by pointer or by Space or Enter, for a theme that draws a key going down. Jali's own styles don't read it.

### docks

*function*, from `jali-layout/docks`

```ts
docks(list: readonly DockDefinition[]): Feature
```

App-lifetime panes that live at Jali's edges (`left`, `right`, `top`, `bottom`), floating over the panes (`float`), or popped out in their own window (`out`, when `popOut()` is also active). Docks sit outside the layout tree: switching presets, resetting a layout or sharing a link leaves them alone, and each person's open state, chosen place and size persist in `storage`. Import `jali-layout/docks.css` beside `jali-layout/styles.css` (or `base.css`).

Side docks run Jali's full height and own the corners; top and bottom docks sit between them. Two or more open docks at the same edge share a tab strip. When space tightens, docks shrink down to their minimum and then float over the layout before any layout pane folds; widening reverses the order. At most one dock floats at a time, and below `phone.below` open docks appear as a sheet over the shown pane.

### dock

*function*, from `jali-layout/docks`

```ts
dock(id: NodeId, ref: ObjectRef, options?: DockOptions): DockDefinition
```

Declare one dock for `docks`. Its `ref` is made by one of the instance's pane kinds (`definePane`), so `useTitle`, `useUnsaved`, `useActivity`, `usePaneState`, `usePaused` and `<PaneHeaderActions>` all work inside it.

**Parameters**

- **`id`** (`NodeId`, required): Stable id for the dock, used by `jali.docks`, personal storage and ⌘K commands.

- **`ref`** (`ObjectRef`, required): Pane ref to render inside the dock.

- **`options`** (`DockOptions`):

Where the dock starts, where it may move, its size bounds on each axis and its initial open state.

**Fields**

- **`at`** (`DockEdge | "float"`): Where the dock opens first before personal storage says otherwise. Defaults to `"left"` when `places` is omitted.

- **`places`** (`readonly DockPlace[]`): Places the person may move this dock to.

- **`size`** (`DockSize`): Bounds on each axis: `width` at the left or right, `height` at the top or bottom, both floating. Each takes `min`, `default` and `max`: numbers in `(0, 1]` are a share of Jali's room on that axis; numbers over `1` are CSS pixels. What's left out comes from the kind's `width` or `height`.

- **`open`** (`boolean`): Whether the dock starts open before personal storage says otherwise.

- **`label`** (`string`): Optional display label for ⌘K commands before the pane sets a title.

## Types

### Feature

*type*, from `jali-layout`

```ts
interface Feature { readonly id: FeatureId }
```

A feature, made by its entry's function. Pass it in `createJali({ features })`; what it contains is Jali's own.

### FeatureId

*type*, from `jali-layout`

```ts
type FeatureId = "urlSync" | "persistLayout" | "palette" | "settings" | "chooser" | "rename" | "popOut" | "pressed" | "docks"
```

Which feature it is. One of each id is kept: a later one takes an earlier one's place.

### PersistLayoutOptions

*type*, from `jali-layout/persist`

```ts
interface PersistLayoutOptions {
  key?: string;
}
```

Options of `persistLayout`.

### RouterHooks

*type*, from `jali-layout/url`

```ts
interface RouterHooks {
  search(): string;
  navigate(search: string, replace: boolean): void;
  listen(onChange: () => void): () => void;
  href?: () => string;
}
```

The router hooks `routerLocation` wraps as a [`LocationPort`](core/types.md#locationport).

### DockDefinition

*type*, from `jali-layout/docks`

```ts
interface DockDefinition<R extends ObjectRef = ObjectRef>
```

A declared dock returned by `dock` and passed to `docks`.

### DockOptions

*type*, from `jali-layout/docks`

```ts
interface DockOptions {
  at?: DockEdge | "float";
  places?: readonly DockPlace[];
  size?: DockSize;
  open?: boolean;
  label?: string;
}
```

Options of `dock`.

### DockSize

*type*, from `jali-layout/docks`

```ts
interface DockSize {
  width?: DockBounds;
  height?: DockBounds;
}
```

A dock's size bounds on each axis: at the left or right it takes `width`, at the top or bottom `height`, and floating both.

### DockBounds

*type*, from `jali-layout/docks`

```ts
interface DockBounds {
  min?: number;
  default?: number;
  max?: number;
}
```

A dock's bounds on one axis: numbers in `(0, 1]` are a share of Jali's room on that axis; numbers over `1` are CSS pixels.
