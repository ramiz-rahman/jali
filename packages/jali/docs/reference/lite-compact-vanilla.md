# Lite, Compact and vanilla

The smaller ways to render a Jali layout. Fixed panels, your own controls, or no React at all.

**New in 0.4.0.** [Check your version](../get-started/upgrading.md). To decide between them, see [Choose a starting point](../get-started/choose.md).

## Lite

### LiteRoot

*component*, from `jali-layout/lite`

```ts
<LiteRoot initial={layout} panels={panels} storageKey? minWidth? minHeight? paneCap? dir? />
```

A fixed set of panels with resizable splits and tabs that fold. It fills its parent, which needs a height. Import `jali-layout/lite.css`, and `row`, `column`, `tabs` and `pane` from `jali-layout/lite`. [Try it in the quickstart](../get-started/quickstart.md#fixed-panes-with-lite).

### LiteProps

*type*, from `jali-layout/lite`

```ts
interface LiteProps
```

What `LiteRoot` takes.

**Fields**

- **`initial`** (`LayoutInput`, required): The starting rows, columns and tabs. Give `LiteRoot` a new React `key` to start another.

- **`panels`** (`Record<string, LitePanel>`, required): A title and content for each pane id in `initial`. It may change at any time.

- **`storageKey`** (`string`): Remembers sizes, tab choices and the last focused panel in local storage under this key.

- **`minWidth`** (`number`): The narrowest a panel gets before it folds, in pixels.

- **`minHeight`** (`number`): The shortest a panel gets before it folds, in pixels, header included.

- **`paneCap`** (`number`): The most panels on screen at once.

- **`dir`** (`"ltr" | "rtl"`): `"rtl"` mirrors the layout, dragging and the arrow keys.

### LitePanel

*type*, from `jali-layout/lite`

```ts
type LitePanel = { title: string; content: ReactNode }
```

One panel of `LiteProps`'s `panels`. Its content stays mounted while another tab is shown.

## Compact

### CompactRoot

*component*, from `jali-layout/compact`

```ts
<CompactRoot jali={jali} label="Notes">{(pane) => content}</CompactRoot>
```

An instance's panes with a row of buttons to switch between them. Your app supplies the controls that open and close panes. It fills its parent, which needs a height. Import `jali-layout/compact.css`. [See an example](../get-started/choose.md#your-own-controls).

Left and Right move along the buttons. Panes that are folded stay mounted.

### CompactProps

*type*, from `jali-layout/compact`

```ts
interface CompactProps
```

What `CompactRoot` takes.

**Fields**

- **`jali`** (`Jali`, required): The instance, from `createJali`.

- **`label`** (`string`, required): What a screen reader calls the row of buttons.

- **`children`** (`(pane: PaneOf) => ReactNode`, required): Returns a pane's content. `pane.ref` says what it shows and `pane.id` is what actions take. Give the content a React `key` made from the ref to reset it when the pane shows something else.

## Vanilla

### defineWorkspaceElement

*function*, from `jali-layout/vanilla`

```ts
defineWorkspaceElement(tagName?: string): (new () => JaliWorkspaceElement) | undefined
```

Registers `JaliWorkspaceElement` as a custom element. Calling it again is safe, and so is calling it on a server, where it does nothing and returns `undefined`. [See an example](../get-started/choose.md#without-react).

**Parameters**

- **`tagName`** (`string`): The element's name.

### JaliWorkspaceElement

*type*, from `jali-layout/vanilla`

```ts
interface JaliWorkspaceElement extends HTMLElement
```

The `<jali-workspace>` element. It mounts once it is on the page and has both `jali` and `renderPane`. It adds a toolbar, `.jali-vanilla-tools`, and a container for the panes, `.jali-vanilla-desk`, and clears both when it leaves the page.

- **`element.jali`**, `jali: Jali | null`: The instance. `null` clears the workspace.

- **`element.renderPane`**, `renderPane: ((pane: PaneOf) => HTMLElement) | null`: Returns the element for a pane. It runs again only when the pane shows something else.

- **`element.toolbarLabel`**, `toolbarLabel: string`: What a screen reader calls the toolbar, also as the `toolbar-label` attribute. Default: `"Workspace panes"`.

### mountWorkspace

*function*, from `jali-layout/vanilla`

```ts
mountWorkspace(jali: Jali, desk: HTMLElement, tools: HTMLElement, render: (pane: PaneOf) => HTMLElement): () => void
```

What `<jali-workspace>` uses, for elements of your own. Returns a function that stops the instance and empties both elements.

**Parameters**

- **`jali`** (`Jali`, required): The instance, from `createJali`.

- **`desk`** (`HTMLElement`, required): Where the panes go: one `<section>` each, placed with `left`, `top`, `width` and `height`. Give the desk a height and `position: relative`, and its sections `position: absolute`.

- **`tools`** (`HTMLElement`, required): Where the buttons that switch panes go. Give it `role="toolbar"` and an `aria-label`.

- **`render`** (`(pane: PaneOf) => HTMLElement`, required): Returns the element for a pane.
