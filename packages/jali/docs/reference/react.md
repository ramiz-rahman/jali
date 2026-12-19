# jali-layout/react

Look up React components, props, hooks and return types.

**Unreleased**. The development branch adds docks, floating panes and the outer `inset` option. [Check your version](../get-started/upgrading.md).

Use these components and hooks with an instance from [jali-layout](core.md). Install React 18.2 or later in the 18 or 19 series. Jali includes its own [icons](#icons).

> **Note: Start with the first 10 names.** New to Jali? Start with the [API overview](overview.md). On this page, most apps begin with `JaliRoot`, `definePane`, `useJali` and `usePane` (and add `useCreateJali`, `usePaneState`, `PaneHeaderActions`, `JaliToasts` and `definePage` as needed). You can skip **Parts**, **Icons** and fine-grained state subscriptions until you build custom chrome.

```sh
npm install jali-layout
```

Styles: `jali-layout/styles.css` is Jali's default theme and all core styles; `jali-layout/base.css` is the core theme and panes/tabs/dividers styles alone, which can be paired with optional per-feature sheets (`jali-layout/dialogs.css`, `jali-layout/shelf.css`, `jali-layout/page.css`, `jali-layout/popout.css`, `jali-layout/docks.css`); `jali-layout/theme.css` is the theme alone; `jali-layout/tailwind.css` points the tokens at your Tailwind theme. See [Tokens](tokens.md).

## Start here

### JaliRoot

*component*, from `jali-layout/react`

```ts
<JaliRoot jali={jali} icons? overlays? settingsExtra?>{children?}</JaliRoot>
```

Example, `App.tsx`:

```tsx
import { JaliRoot, JaliView, PageBar } from "jali-layout/react";
import { store } from "./store";

// <JaliRoot> draws the panes and their dialogs. Your chrome goes inside it, with <JaliView /> where the panes go.
export function App() {
  return (
    <JaliRoot jali={store} className="app" overlays={<div id="toasts" />}>
      <header className="topbar" data-jali-chrome="">
        <strong>Sales desk</strong>
        <PageBar />
      </header>
      <JaliView />
    </JaliRoot>
  );
}
```

Draws an instance: its panes, "Discard unsaved changes?", the live region, and the dialogs of the features it has: the command palette (`palette()`), Settings (`settings()`) and the "Add to tabs of…" chooser (`chooser()`). See [Features](features.md). While it is mounted, it starts the instance's keys, Back and Forward, theme and saving ([`Jali`](core/types.md#jali)'s `start`), and stops them when it unmounts.

`<JaliRoot jali={jali} />` is a whole app. To add your own chrome, pass children and put `<JaliView />` where the panes go.

The root is a `<div data-jali>` that the instance attaches to, so focus, drag and F6 stay inside it. The dialogs render after it, in a `<div data-jali-layer>` (styled `display: contents`), which counts as the instance's for its keys. Each dialog is modal: focus goes into it, Tab stays inside it, the root is `inert` while it is open, and focus goes back where it was when it closes. Mark your own chrome inside it with `data-jali-chrome` and Jali never pulls focus out of it.

Two things are yours to render. **The shelf** (tucked panes as chips): put `Shelf` in your status line or footer, or tucked panes have nowhere to come back from but ⌘K "Show a pane from the shelf". **Toasts**: Jali sends them as the `toast` event, `useJaliEvent("toast", show)` (closes and tucks come with Undo, which ⌘K ⌘Z also runs) and shows none itself; render them with your toaster in `overlays`.

**Props**

- **`jali`** (`Jali`, required): The instance, from `createJali`.

- **`children`** (`ReactNode`): Rendered inside the root: `<JaliView>` and your chrome.

- **`overlays`** (`ReactNode`): Rendered after the root: things that must sit outside the instance, such as a toaster. Focus is never pulled back from outside the root. While one of Jali's dialogs is open they are inert, as the instance behind it is, so a toast's Undo can't be reached until it closes; Jali's own announcements are still heard. They sit in an element of their own (`[data-jali-overlays]`, `display: contents`), so a toaster lays out as it would without it. That element takes the root's `data-theme` and `--jali-*` tokens, and while a pane is the browser's full screen it is inside that pane, so a toast is still on screen.

- **`icons`** (`Partial<JaliIcons>`): Your own icons for any of the names Jali draws (`{ close: MyClose }`); the others stay Jali's. See [Icons](#icons).

- **`parts`** (`JaliParts`): Parts of Jali's you draw yourself, in its place. `{ activity: MyMark }` draws each pane's activity mark (after its title, in its tab, the switcher and menus, and on the shelf), given `{ activity, label, shape }` (`ActivityMarkProps`). One that throws draws nothing. To restyle Jali's own mark instead, use `data-activity` and the status tokens (`--jali-working`, `--jali-live`, `--jali-blocked`, `--jali-failed`).

- **`settingsExtra`** (`ReactNode`): Your own settings, as `<fieldset>`s with a `<legend>`, shown at the end of the Settings panel. Store their values yourself. A row that is a radio or checkbox and its words matches Jali's as `<label className="jali-setting">` (the `settingRow` part).

- **`aria-label`** (`string`): The instance's name, over `createJali({ label })`, read at every render. It names Jali's landmark, and each landmark inside carries it.

- **`aria-labelledby`** (`string`): The id of a visible heading that names the instance; the landmarks inside carry its text.

- **`onError`** (`(error: unknown) => void`): Hears a throw in your code inside the root or in Jali's own parts. The root shows "… could not be shown" with Retry in place of what failed, and your app around it stays. Giving the root another instance clears the failure and renders the new instance, without mounting your healthy children again. A dialog that throws closes itself, as Esc would, and reports here, so the next dialog opens normally. A pane's own failures go to `onPaneError`.

- **`...rest`** (`HTMLAttributes<HTMLDivElement>`): Passed to the root `<div>` (`className`, `style`, `id`). `ref` and `data-jali` are Jali's.

### JaliView

*component*, from `jali-layout/react`

```ts
<JaliView />
```

Example, `App.tsx`:

```tsx
import { JaliRoot, JaliView, Shelf } from "jali-layout/react";
import { store } from "./store";

// Chrome of your own: children of <JaliRoot>, with <JaliView /> where the panes go. The root still renders the
// dialogs, the live region and the full-screen layer, and starts and stops the instance.
export function App() {
  return (
    <JaliRoot jali={store} className="app">
      <JaliView />
      <footer className="status">
        <Shelf />
      </footer>
    </JaliRoot>
  );
}
```

The panes, or the curated page while one is open. Takes no props. `<JaliRoot>` renders it when it has no children; place it yourself when you add chrome.

## Defining panes and pages

### definePane

*function*, from `jali-layout/react`

```ts
definePane(kind: string, options: PaneOptionsReact): Pane
```

Example, `kinds.tsx`:

```tsx
import { definePane, useLauncher } from "jali-layout/react";

// A list of orders, and one order. Each says what it shows, its title and the narrowest it works at.
export const ordersKind = definePane("orders", {
  title: "Orders",
  width: { min: 320 },
  height: { min: 200 },

  // A native list of buttons: Tab reaches each order, Enter or a click selects it, and a double-click opens it.
  Component: ({ select, openBeside }) => (
    <ul aria-label="Orders">
      {[1041, 1042, 1043].map((id) => (
        <li key={id}>
          <button
            type="button"
            onClick={() => select(orderKind({ id }))}
            onDoubleClick={() => openBeside(orderKind({ id }))}
          >
            Order {id}
          </button>
        </li>
      ))}
    </ul>
  ),
});

export const orderKind = definePane("order", {
  params: { id: Number },
  title: ({ id }) => `Order ${id}`,
  width: { min: 280, comfortable: 420, max: 720 },
  height: { min: 200 },

  Component: ({ params }) => <article>Order {params.id}</article>,
});

// What Split and "New tab here" open until the person chooses: the `launcher`.
export const launcherKind = definePane("launcher", {
  title: "New pane",
  scratch: true,

  Component: ({ openHere }) => {
    const { recent, titleOf } = useLauncher();
    return (
      <ul aria-label="Recent">
        {recent.map((ref, i) => (
          <li key={i}>
            <button onClick={() => openHere(ref)}>{titleOf(ref)}</button>
          </li>
        ))}
      </ul>
    );
  },
});
```

Defines a kind of pane: what it shows (its params), its title and sizes, and the component that renders it. Pass your kinds to `createJali({ panes })`.

The result is also how you name an object of the kind: `orderKind({ id: 1041 })` is the [ref](../get-started/key-concepts.md#ref) `{ kind: "order", params: { id: 1041 } }`, to open, peek, select or put in a layout. When the kind declares `params`, the call is typed: a missing required param, a wrongly typed one or one the kind doesn't declare is a type error. Params are declared with `Number`, `String`, `Boolean`, [`oneOf`](core.md#oneof) and [`optional`](core.md#optional), imported from `jali-layout`.

**Parameters**

- **`kind`** (`string`, required): The kind's name. Every pane of this kind carries it, and links name it.

- **`options`** (`PaneOptionsReact`, required):

Everything in [`PaneOptions`](core/types.md#paneoptions) (`params`, `title`, `width`, `height`, `shows`, `identity`, `scratch`, `inRecent`, `holdWhileResizing`, `follow`, `selects`), and:

**view fields**

- **`Component`** (`ComponentType<PaneProps<P>>`, required): Renders the pane's content. It stays mounted while the pane is folded, tabbed, tucked or moved.

- **`Loading`** (`ComponentType<PaneProps<P>>`): Shown while `Component` suspends (for example, it reads data with `use()`). It gets the same props. Default: a quiet "Loading…". The pane's activity is `"loading"` meanwhile.

- **`Missing`** (`ComponentType<MissingProps>`): Shown in place of `Component` when the pane's params can't be read: a required one missing, or a value its type can't read. It gets `MissingProps`, so it can explain in the kind's own words and offer a way on. Render it from `Component` too, for params that read but name nothing. Default: Jali's own message, naming the param.

- **`icon`** (`JaliIcon`): The kind's icon in the header, tab and shelf: any component that takes `{ size, className, "aria-hidden" }`, such as Phosphor's `FileTextIcon`, which matches Jali's own. Jali passes `size` and `aria-hidden`, never a weight, so your icon set's default or its context decides it. Without one, the `defaultKind` icon (a pane with its title bar).

**Returns** `Pane<P>`: The kind, callable: `(params) => ObjectRef`.

### Pane

*type*, from `jali-layout/react`

```ts
type Pane<P = any> = PaneKindDef & {
  (params: P): ObjectRef;
  readonly kind: string;
}
```

A kind made with `definePane`. `P` is its params' type; `Pane` alone is any kind, for a list of them.

### PaneKindDef

*type*, from `jali-layout/react`

```ts
interface PaneKindDef extends PaneKindBase {
  icon?: JaliIcon;
  Component: ComponentType<PaneProps<any>>;
  Loading?: ComponentType<PaneProps<any>>;
  Missing?: ComponentType<MissingProps>;
}
```

A kind as an instance keeps it: its options and its React parts. A `Pane` is one of these you can call.

### PaneOptionsReact

*type*, from `jali-layout/react`

```ts
interface PaneOptionsReact<P> extends PaneOptions<P> {
  icon?: JaliIcon;
  Component: ComponentType<PaneProps<P>>;
  Loading?: ComponentType<PaneProps<P>>;
  Missing?: ComponentType<MissingProps>;
}
```

The options of `definePane`.

### MissingProps

*type*, from `jali-layout/react`

```ts
interface MissingProps extends PaneProps<Params> {
  problems: readonly ParamProblem[];
  close: () => void;
}
```

What a kind's `Missing` gets: everything `PaneProps` has, with `params` as the ref gave them (a value Jali couldn't read stays as it came, a missing one is absent), and:

**Props**

- **`problems`** (`readonly ParamProblem[]`, required): Each param that is missing (`value` undefined) or holds a value its type can't read. Empty when your own `Component` renders `Missing` for params that read but name nothing.

- **`close`** (`() => void`, required): Close the pane, with Undo; in the peek sheet, close the peek.

It renders inside the pane, so the pane's hooks (`useTitle`, `useCommands`, `useActivity`) work in it.

### PaneProps

*type*, from `jali-layout/react`

```ts
interface PaneProps<P = Params>
```

Example, `order-note.tsx`:

```tsx
import { useState } from "react";
import {
  definePane,
  useActivity,
  useCommands,
  useUnsaved,
  type PaneProps,
} from "jali-layout/react";
import { FileTextIcon } from "@phosphor-icons/react";

// Declared before the component, so the component is typed from it: params is { id: number }.
const orderNoteParams = { id: Number };

function OrderNote({ params, paused }: PaneProps<typeof orderNoteParams>) {
  const [draft, setDraft] = useState("");
  // Unsaved work: closing or replacing this pane asks first while it is set.
  useUnsaved(draft && "a note that is not saved");
  // Commands in ⌘K while the pane is focused.
  useCommands([
    {
      id: "save",
      title: "Save note",
      keys: "Mod+S",
      disabled: draft ? false : "Nothing to save",
      run: () => setDraft(""),
    },
  ]);
  // What the pane is doing, for its header, tab and the shelf.
  useActivity(paused ? "idle" : "working");
  return (
    <textarea
      aria-label={`Note on order ${params.id}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
    />
  );
}

export const orderNoteKind = definePane("order-note", {
  params: orderNoteParams,
  title: ({ id }) => `Note on order ${id}`,
  icon: FileTextIcon,
  width: { min: 280, max: 640 },
  Component: OrderNote,
});
```

What a kind's `Component` gets. Components below it read the same with `usePane`. To type a component written apart from its kind, declare the params first and pass their declaration: `const orderParams = { id: Number }`, then `PaneProps<typeof orderParams>` (`params` is `{ id: number }`). `PaneProps<{ id: number }>`, the params' own type, also works.

Keys: content first. Claim the keys you use with `event.preventDefault()` (J and K, Space, Enter, ⌘Z for your own undo, the first Esc) and let the rest bubble; single character keys must act only while your content has focus. Content that needs every key (an editor) marks itself `data-pane-keys="content"`; the instance then takes only F6 and Shift+F6 there.

**Props**

- **`params`** (`P`, required): What the pane shows, read with the kind's `params` types. A ref missing a required param, or holding a value its type can't read, never gets here: its pane shows the kind's `Missing`, or a message naming the param.

- **`node`** (`PaneNode`, required): The layout node, with the full ref (`node.ref`). In the peek sheet, a node that is not in the layout.

- **`paused`** (`boolean`, required): The pane is out of sight: behind a tab, tucked, folded, behind a maximised pane, or scrolled out of its row. Pause subscriptions and timers; keep state.

- **`focused`** (`boolean`, required): The pane has focus.

- **`inPeek`** (`boolean`, required): Rendered in the peek sheet rather than a pane.

- **`openBeside`** (`(ref: ObjectRef, options?: OpenBesideOptions) => ActionResult`, required): Open `ref` beside this pane; focus stays here, unless it goes in front of this pane for want of room, or a phone shows it (`noRoom`, see [`NoRoom`](core/types.md#noroom)). The selected item opens a following detail (kept if one already follows); another link replaces this pane's earlier plain link of the same kind. `{ edge: "bottom" }` opens it below this pane; any edge, as on screen (see [`OpenBesideOptions`](core/types.md#openbesideoptions)). Returns what `jali.actions.openBeside` does: `pane` is the pane that shows `ref`.

- **`openHere`** (`(ref: ObjectRef) => ActionResult`, required): Show `ref` in this pane. If it is open elsewhere, that pane is focused instead. In the peek sheet, which has no pane of its own, `{ ok: false, reason: "unavailable" }`.

- **`peek`** (`(ref: ObjectRef | null) => ActionResult`, required): Open or move the peek sheet; `null` closes it. When this pane has a following detail of the ref's kind on screen, the detail shows the item instead of the peek sheet, and no sheet opens (see [`JaliActions`](core/types.md#jaliactions)).

- **`select`** (`(ref: ObjectRef | null, options?: { inResults?: boolean }) => ActionResult`, required): Report the item a list is on. An open peek from this pane follows it at once; this pane's following detail once it rests. `{ inResults: false }`: the filter no longer shows `ref`. Report the selection before opening it, so the opened pane is linked to it.

- **`dismiss`** (`() => void`, required): Close this pane quietly, with no undo toast: for the launcher.

### definePage

*function*, from `jali-layout/page`

```ts
definePage(page: Page): Page
```

Example, `loan-review.tsx`:

```tsx
import { FileTextIcon, UserIcon } from "@phosphor-icons/react";
import { pane, row } from "jali-layout";
import { definePage } from "jali-layout/page";
import { definePane } from "jali-layout/react";

const borrower = definePane("borrower", {
  params: { application: Number },
  title: "Borrower",
  Component: () => null,
});
const documents = definePane("documents", {
  params: { application: Number },
  title: "Documents",
  Component: () => null,
});

// A curated page about one loan application: two views, a queue at the left and a header over the tabs.
export const loanReview = definePage({
  id: "loan-review",
  name: "Loan review",
  itemNoun: "application",
  roles: [
    { id: "borrower", label: "Borrower", priority: "primary", icon: UserIcon },
    { id: "documents", label: "Documents", priority: "supporting", icon: FileTextIcon },
  ],
  home: "borrower",
  firstItem: 1,
  // What each view shows for an application.
  bind: (item) => ({
    borrower: borrower({ application: item }),
    documents: documents({ application: item }),
  }),
  // Split view's designed layout. A view's pane has the view's id as its id and its role.
  build: (item) =>
    row(
      pane(borrower({ application: item }), {
        id: "borrower",
        role: "borrower",
        priority: "primary",
      }),
      pane(documents({ application: item }), {
        id: "documents",
        role: "documents",
        priority: "supporting",
      }),
    ),
  Rail: ({ item, showItem }) => (
    <nav aria-label="Applications">
      {[1, 2, 3].map((n) => (
        <button key={n} aria-current={n === item} onClick={() => showItem(n)}>
          Application {n}
        </button>
      ))}
    </nav>
  ),
  Header: ({ item }) => <h1>Application {item}</h1>,
});
```

Defines a curated page: one item at a time (a loan application, a customer), its views as tabs, the item's header above the tabs (`Header`) and, optionally, a list of items at the left (`Rail`, which calls `showItem(item)` to show another). Pass it to `createJali({ page })`. It returns a copy of `page` that carries the code that runs a page and the parts that draw it. That code comes only with `definePage`, so an app without a curated page ships none of it.

**Returns** `Page`:

### Page

*type*, from `jali-layout/page`

```ts
interface Page<I extends ItemId = any> extends PageBase<PageView, I> {
  Rail?: ComponentType<{ item: I; showItem: (item: I) => void }>;
  Header: ComponentType<{ item: I }>;
}
```

A curated page for React: [`PageBase`](core/types.md#pagebase) with its header and, if it has one, its rail. Without a `Rail`, the header, tabs and panes take the whole width. `I` is the item id's type, `number` or `string`, as in `firstItem`. Let `Header`'s height at a given width follow from CSS (wrapping or container queries) rather than a script's `ResizeObserver`, so docks measure the real chrome height before paint.

### PageView

*type*, from `jali-layout/page`

```ts
interface PageView extends RoleBase { icon: JaliIcon }
```

One of a curated page's views, with the icon for its tab.

## Inside a pane

Each of these acts for the pane it is called in, from any depth inside the kind's component.

### usePane

*hook*, from `jali-layout/react`

```ts
usePane(kind?: Pane): PaneProps<params of kind>
```

The pane's `PaneProps`, for components below the kind's own: `const { params, openBeside } = usePane(order)`, with `params` typed from the kind, no cast. In development, a component in a pane of another kind is an error. Without a kind, the params are plain values (`Params`), for a component any kind renders. Throws outside a pane.

**Returns** `PaneProps<P>`:

### usePaused

*hook*, from `jali-layout/react`

```ts
usePaused(): boolean
```

Whether the pane it is called in is paused: out of sight, behind a tab or a maximised pane, folded, tucked or scrolled out of its row (the pane's `paused` prop). `false` outside a pane, so a hook your panes and your own chrome share can call it anywhere: a data read that waits while its pane is out of sight, `useRows(table, query, { paused: usePaused() })`, needs no prop threaded down to it and no provider of your own. Unlike `usePane`, it never throws.

**Returns** `boolean`:

### useActivity

*hook*, from `jali-layout/react`

```ts
useActivity(activity: PaneActivity | undefined): void
```

Report what the pane is doing (`"loading"`, `"working"`, `"live"`, `"needs-you"`, `"error"` or `"idle"`), for its header, its tab, the shelf and the status line. `"working"` is work the person waits for; `"live"` is ongoing, healthy work that is meant to go on, such as recording, streaming or playback, and reads "Live" rather than "Working". `undefined` clears it, the same as `"idle"`, and so does the component unmounting. Reported again whenever it changes.

Several components in a pane may each report: the pane shows the most pressing (error, needs you, working, loading, live), and one unmounting clears only its own.

### useUnsaved

*hook*, from `jali-layout/react`

```ts
useUnsaved(what: string | null | false | undefined): void
```

Report unsaved work in words (`"an unsaved query"`), or a falsy value once it is saved, so `useUnsaved(dirty && "an unsaved note")` works. While a pane has some, closing it, closing others, a preset or showing another object in it asks first; a following detail keeps its object. Moving, tabbing, folding and tucking never ask. Cleared when the component unmounts.

Several components in a pane may each report: the pane has unsaved work while any of them has some, and the question lists every distinct text. One saving or unmounting clears only its own.

### useTitle

*hook*, from `jali-layout/react`

```ts
useTitle(title: string | null | undefined, options?: { short?: string | null }): void
```

Name the pane from its data: `useTitle(customer.data?.name)` shows "Acme Ltd" rather than the kind's "Customer 12". While set, it replaces the kind's `title` in the header, the tab, the shelf, the palette, the switcher, announcements and `jali.model().pane(id)?.title`, and the peek sheet while it shows the same object. In a curated page, the view's label still names the pane, and this title is shown beside it. `null` or `undefined` goes back to the kind's title.

When several components in a pane set a title, the innermost one wins (after the first mount, the one mounted last); one unmounting goes back to the next.

It is cleared when the component unmounts and when the pane shows another object, then set again from the next render. It is not saved, so a reload shows the kind's title until the data loads.

`short` is a shorter name for a tab too narrow for the whole one: `useTitle("Application 4 for Ada Lovelace", { short: "#4" })`. A tab squeezed below its whole title (down to `--jali-tab-min`) shows the short one, and shortens that with an ellipsis only if it doesn't fit either. Its tooltip, its accessible name, the tab menus, ⌘K and announcements keep the whole title. It goes with the title.

In the peek sheet's own content, it names the sheet, for the object the sheet shows: on a curated page in Single view, where links peek, the sheet says "Acme Ltd" rather than "Customer 12" even when no pane shows that customer. The sheet takes, in order: its own content's `useTitle`, then that of a pane in the layout showing the same object, then the kind's `title`. Its own name goes when the sheet closes or shows another object.

### usePaneAttributes

*hook*, from `jali-layout/react`

```ts
usePaneAttributes(attributes: Record<`data-${string}`, string> | null | undefined): void
```

Mark the pane from its data with `data-*` attributes, so your styles can tell it apart: `usePaneAttributes({ "data-connection": "production" })` on a query pane connected to production. Jali puts them on everything that stands for the pane: its section, its tab in any strip (folded and tucked too), its shelf chip, its entry in the phone's pane switcher, the tab and shelf menus, and the peek sheet while it shows the pane's object. Jali gives them no style of its own.

When several components in a pane set attributes, the innermost one's are used (after the first mount, the one mounted last); one unmounting goes back to the next.

Only `data-*` names are kept, and not the ones Jali's own parts use (`data-pane`, `data-tab`, `data-focused`, `data-jali-*` and the rest). `null` or `undefined` clears them. They are cleared when the component unmounts and when the pane closes or shows another object, then set again from the next render. They are not saved. The peek sheet's own content can't set them.

### useHeaderActions

*hook*, from `jali-layout/react`

```ts
useHeaderActions(controls: ReactNode): void
```

Put the pane's own controls in its header. Jali places them in `.jali-pane-tools`, in this order: the grip, the title (or tabs), Following / Kept, your controls, then Jali's buttons. Pass them on every render, like any JSX. `null` takes them away, as does the component unmounting. One set shows per pane, chosen as a title is: of calls mounted together, the innermost call's; after that, the latest mounted call's that has controls. Each call is its own, so a component that unmounts takes only its controls away, and the previous call's show again.

They render inside the pane's context, so the pane's hooks work in them, as do providers above `<JaliRoot>`. A provider inside your own component doesn't reach them — render `PaneHeaderActions` inside that provider when controls need it.

A narrow header gives way before its title gets shorter than a few characters: first Jali's tuck, maximise, full screen and pop out move into the pane's menu, then your controls are hidden too (`data-narrow="tools"`) and the menu lists the pane's commands (`useCommands`) in their place. So give each control a command as well, or it can't be reached in a very narrow pane. The peek sheet has no header, so the controls aren't shown there.

### PaneHeaderActions

*component*, from `jali-layout/react`

```ts
<PaneHeaderActions>{children}</PaneHeaderActions>
```

Put the pane's own controls in its header, portalled from where `<PaneHeaderActions>` renders. Because the controls stay in your component's React tree, providers created inside the pane (such as a form, editor or selection context) reach them, as do the pane's hooks and providers above `<JaliRoot>`.

Shares the same `.jali-pane-tools` slot and render-order precedence as `useHeaderActions`: of those mounted together, the innermost wins; after that, the latest mounted with controls. Rendering `null`, `false`, nothing, or unmounting releases only this component's claim and restores the previous one. A narrow header hides them once Jali's buttons have moved (`data-narrow="tools"`) and lists the pane's commands (`useCommands`) in the pane's menu, so give each control a command as well. Renders nothing in the peek sheet (which has no header), and throws outside a pane.

### useCommands

*hook*, from `jali-layout/react`

```ts
useCommands(commands: readonly PaneCommand[]): void
```

The commands this pane lists first in the palette while it is focused. Pass them on every render: they are listed again only when an id, title, keys label or disabled reason changes, and each runs the latest `run` it was given, so `run` can close over current state. Removed when the component unmounts.

Several components in a pane may each add commands: they are listed in render order (a parent's before its children's), the first of a repeated id kept, and one unmounting removes only its own.

### useLauncher

*hook*, from `jali-layout/react`

```ts
useLauncher(): LauncherSources
```

For the instance's launcher: what the person can choose from.

**Returns** `LauncherSources`:

### LauncherSources

*type*, from `jali-layout/react`

```ts
interface LauncherSources {
  recent: ObjectRef[];
  isOpen(ref: ObjectRef): boolean;
  titleOf(ref: ObjectRef): string;
}
```

Recent (newest first), whether an object is already open in another pane, and an object's title.

### usePaneState

*hook*, from `jali-layout/react`

```ts
usePaneState<T>(key: string, initial: T, options?: PaneStateOptions<T>): [T, (next: T | ((prev: T) => T)) => void]
```

Example, `OrdersTable.tsx`:

```tsx
import { usePaneState } from "jali-layout/react";

type Sort = { column: "id" | "total"; dir: "asc" | "desc" };

// Kept by Jali: through folds, tabs and reloads. Dropped when the pane closes or shows another object.
export function OrdersTable() {
  const [sort, setSort] = usePaneState<Sort>("sort", { column: "id", dir: "asc" });
  const flip = () => setSort((s) => ({ ...s, dir: s.dir === "asc" ? "desc" : "asc" }));
  return (
    <button onClick={flip}>
      Sorted by {sort.column}, {sort.dir}
    </button>
  );
}
```

State the instance keeps for a pane: it survives the pane being tabbed, folded, tucked or moved, and a reload (saved on this device 400 ms after it changes). It is dropped when the pane closes for good or shows another object, and when the person discards the pane's unsaved work. It belongs to the object the pane shows, not to the pane's id: a pane that shows another object under the same id (after a reload, or a new pane under a closed pane's id) starts from `initial`, and an undo that brings the pane back brings its state back. Use it for what a person expects back (a sort, a draft, a scroll position) and React state for the rest.

In the peek sheet there is no pane, so the state is local and goes with the sheet.

**Parameters**

- **`key`** (`string`, required): The value's name within the pane.

- **`initial`** (`T`, required): Used until a value is set. Read once, as with `useState`: a new object on each render doesn't change the value, and an updater's `prev` is the first `initial` while nothing is stored. Must be JSON.

- **`options`** (`PaneStateOptions<T>`): `parse`, to check what was stored before it is used as `T`.

**Returns** `[T, (next: T | ((prev: T) => T)) => void]`: The value, and a setter that takes a value or an updater. Values must be JSON.

### PaneStateOptions

*type*, from `jali-layout/react`

```ts
interface PaneStateOptions<T> {
  parse?: (stored: unknown) => T | undefined;
}
```

How `usePaneState` reads a stored value. Stored state was written by an earlier version of the app, or edited by hand, so it isn't trusted as `T`: `parse` gets what storage held and returns the value to use, or `undefined` to use `initial`. A parse that throws counts as `undefined`. A rejected value stays stored until the pane sets its own. Each stored value is parsed once, so a parse that builds a new object still gives the same value on every render.

### PaneLink

*component*, from `jali-layout/react`

```ts
<PaneLink to={ref} target="beside" | "here" | "peek" options={...} href={...}>…</PaneLink>
```

A link that opens `to` in Jali: beside the current pane by default (`openBeside`), in place (`target="here"`), or in the peek sheet (`target="peek"`). Works inside any pane and anywhere else inside `<JaliRoot>` (where it acts on the focused pane). When `href` is given it renders an `<a href={href}>` so Cmd/Ctrl-click and "Open in new tab" keep working; without `href` it renders a `<button type="button">`. Carries `data-jali-link` for styling, and types `to` from your registered instance (`Register`).

### PaneLinkProps

*type*, from `jali-layout/react`

```ts
interface PaneLinkProps extends Omit<HTMLAttributes<HTMLElement>, "onClick"> {
  to: RefsOf<RegisteredJali>; target?: "beside" | "here" | "peek";
  options?: OpenBesideOptions; href?: string; disabled?: boolean;
  onClick?: (event: MouseEvent<HTMLElement>) => void; children?: ReactNode;
}
```

The props of `PaneLink`.

## The instance in React

### useCreateJali

*hook*, from `jali-layout/react`

```ts
useCreateJali<T extends AnyJali>(create: () => T): T
```

Create one Jali instance per component mount, safe for server rendering and React Strict Mode. Calls `create` once (so server requests never share an instance), keeps the same instance across re-renders and Strict Mode's development remount, and calls `jali.destroy()` when the component really unmounts.

### useJali

*hook*, from `jali-layout/react`

```ts
useJali(): Jali
```

The instance from the nearest `<JaliRoot>`: its `actions`, `on`, `getLayout` and `setLayout`, `keymap`, `presets` and state. Reading it does not subscribe; use `useJaliState` or `useJaliModel` for values that change. Throws outside `<JaliRoot>`.

**Returns** `Jali`:

### useJaliState

*hook*, from `jali-layout/react`

```ts
useJaliState<T>(select: (s: JaliState) => T, isEqual?: (a: T, b: T) => boolean): T
```

Example, `StatusLine.tsx`:

```tsx
import { useJaliShortcut, useJali, useJaliModel, useJaliState } from "jali-layout/react";

// A status line: reads exactly what it shows, so it re-renders only when that changes.
export function StatusLine() {
  const zoomed = useJaliState((s) => !!s.view.zoomed);
  const shown = useJaliModel((m) => m.panes.filter((p) => p.where === "shown").length);
  const focused = useJaliModel((m) => m.panes.find((p) => p.focused)?.title);
  const { actions } = useJali();
  const keys = useJaliShortcut("pane.zoom");
  return (
    <footer>
      {shown} panes on screen · {focused ?? "nothing focused"}
      <button title={keys ? `Maximise · ${keys}` : "Maximise"} onClick={() => actions.toggleZoom()}>
        {zoomed ? "Restore" : "Maximise"}
      </button>
    </footer>
  );
}
```

Subscribes to one value of the state ([`JaliState`](core/types.md#jalistate)). The component re-renders when that value changes, compared with `isEqual` (`Object.is` unless given). The state keeps each field's object while it is the same, so picking `s.view` or `s.selection` re-renders only when that changes. A selector may return a new object or array; pass your own equality function (one that compares its values, say) to re-render only when one of them changed.

**Parameters**

- **`select`** (`(s: JaliState) => T`, required): Picks the value.

- **`isEqual`** (`(a: T, b: T) => boolean`): Whether two picks are the same. Default `Object.is`.

**Returns** `T`:

### useJaliModel

*hook*, from `jali-layout/react`

```ts
useJaliModel(): JaliModel
useJaliModel<T>(select: (m: JaliModel) => T, isEqual?: (a: T, b: T) => boolean): T
```

Example, `OpenPanes.tsx`:

```tsx
import { Activity, KindIcon, useJaliModel, useJaliState } from "jali-layout/react";

// Your own list of open panes, with Jali's icon and activity marks.
export function OpenPanes() {
  const m = useJaliModel();
  const activity = useJaliState((s) => s.activity);
  return (
    <ul>
      {m.panes.map((p) => (
        <li key={p.id}>
          <KindIcon kind={p.ref.kind} size={14} /> {p.title} <Activity activity={activity[p.id]} />
        </li>
      ))}
    </ul>
  );
}
```

The layout as it is on screen, subscribed: every pane, with its title and where it is ([`JaliModel`](core/types.md#jalimodel)). A new object only when a pane changed, and each pane keeps its object while it is the same. With a selector, only what it picks, re-rendering when that changes by `isEqual`: `useJaliModel((m) => m.pane(id)?.where)` re-renders only when that pane moves.

**Returns** `JaliModel`:

### useFollowers

*hook*, from `jali-layout/react`

```ts
useFollowers(id: NodeId | undefined): readonly PaneOf[]
```

The panes that follow pane `id`'s selection, in tree order: linked to it and following, so not a kept detail or a plain link. A list asks it whether anything beside it shows what it selects (each pane's `ref.kind` and `where`), and opens a pane when nothing does. It re-renders when one of them comes, goes or changes. See [Following a list](../learn/following.md).

### useIsShown

*hook*, from `jali-layout/react`

```ts
useIsShown(id: NodeId | undefined): boolean
```

Whether pane `id` is on screen, re-rendering only when that changes: `jali.model().isShown(id)`, subscribed. `false` while the pane is behind a tab, folded, tucked or gone, and for `undefined`. For a pane that shows what another one is doing only while that one can be seen: a map that marks a list's results while the list is on screen.

### useJaliEvent

*hook*, from `jali-layout/react`

```ts
useJaliEvent(event: JaliEvent, handler: (e: JaliEvents[event]) => void): void
```

Hear one of the instance's events while the component is mounted: `useJaliEvent("open", ({ ref }) => …)`, `useJaliEvent("toast", show)`. It always calls the latest `handler`, so an inline function is fine, and stops listening on unmount. Typed by the app's instance once it is registered (`Register`). See [`JaliEvents`](core/types.md#jalievents).

### useJaliTheme

*hook*, from `jali-layout/react`

```ts
useJaliTheme(): "light" | "dark"
```

The theme in use: the person's setting, or the system's when they chose "System". For a toaster or anything else of yours that needs to match.

### useJaliShortcut

*hook*, from `jali-layout/react`

```ts
useJaliShortcut(id: string): string
```

A command's keys in this instance's keymap, for a tooltip ("⌘K ⌘[" or "Ctrl+K Ctrl+["); `""` when unbound. Safe to prerender: on a server and while the page hydrates it prints keys for `"other"` ("Ctrl+K Ctrl+["), since a server can't know the reader's platform, then React renders it again with the reader's. A page rendered only in the browser gets the reader's keys on its first render.

**Parameters**

- **`id`** (`string`, required): A command id.

**Returns** `string`:

### ClientOnly

*component*, from `jali-layout/react`

```ts
<ClientOnly>{children}</ClientOnly>
```

Its children in the browser only: nothing on a server or while the page hydrates, then the children. Wrap `<JaliRoot>` in it on a page a server renders (Next, Astro, Remix): Jali measures its box to fit its panes, which a server can't do, so it mounts once the page is in the browser. Works outside `<JaliRoot>`. See [Server rendering](../get-started/installation.md#server-rendering-next-astro-remix).

**Parameters**

- **`children`** (`ReactNode`): What to render once the page is in the browser.

### useHydrated

*hook*, from `jali-layout/react`

```ts
useHydrated(): boolean
```

`false` on a server and while the page hydrates; `true` after, and on every render of a page rendered only in the browser. For what your page shows until Jali mounts (a placeholder the workspace's size), or anything else that must render the same on the server. Works outside `<JaliRoot>`.

**Returns** `boolean`:

## Parts

**Advanced (custom chrome and parts).** Skip this section if `<JaliRoot jali={jali} />` renders your whole layout. Chrome of your own goes inside `<JaliRoot>`, around `<JaliView />`: the root renders the dialogs, the live region and the full-screen layer for every way of using Jali. These parts are for that chrome; each must be inside `<JaliRoot>`, and none takes props unless shown.

### PageBar

*component*, from `jali-layout/react`

```ts
<PageBar />
```

A curated page's controls, for your top bar: the Single / Split view switch, in Split view the "N opened panes" group with Back to the page, and Reset. Renders nothing while no page is open.

### Shelf

*component*, from `jali-layout/react`

```ts
<Shelf />
```

The panes the person tucked, as chips grouped by home (with Put back), for a status line. Folded panes are not here: they wait behind their tab strip's **N folded** chip. Arrow keys move between chips, Enter shows one, Shift+Enter puts it back. Renders nothing when no pane is tucked.

### KindIcon

*component*, from `jali-layout/react`

```ts
<KindIcon kind={kind} size={16} />
```

Example, `OpenPanes.tsx`:

```tsx
import { Activity, KindIcon, useJaliModel, useJaliState } from "jali-layout/react";

// Your own list of open panes, with Jali's icon and activity marks.
export function OpenPanes() {
  const m = useJaliModel();
  const activity = useJaliState((s) => s.activity);
  return (
    <ul>
      {m.panes.map((p) => (
        <li key={p.id}>
          <KindIcon kind={p.ref.kind} size={14} /> {p.title} <Activity activity={activity[p.id]} />
        </li>
      ))}
    </ul>
  );
}
```

A kind's icon at `size`, `aria-hidden`; the `defaultKind` icon (a pane with its title bar, unless you replaced it) for an unknown kind or one without an icon.

**Props**

- **`kind`** (`string`, required): The kind's name.

- **`size`** (`number`): Pixels. Left out, the icon is sized as a pane title's, from `--jali-icon-header` + 2px (16px by default).

- **`className`** (`string`): Passed to the icon.

### Activity

*component*, from `jali-layout/react`

```ts
<Activity activity={activity} shape? />
```

A pane's activity mark. Renders nothing for `idle` or `undefined`, and the app's own mark where `<JaliRoot parts={{ activity }}>` gives one. An `error` dot is for screen readers only: Jali shows an error by colouring the pane's title and icon (`--jali-failed`), with the word in the title's tooltip.

**Props**

- **`activity`** (`PaneActivity | undefined`, required): What the pane reported (`useActivity`).

- **`shape`** (`boolean`): `false`: a coloured dot labelled for screen readers ("Loading", "Working", "Live", "Needs you", "Error"). `true`: the shelf's mark, a shape as well as a colour (a ring for loading and working, a dot in a halo for live, breathing slowly, "!" for needs-you, a cross for error), hidden from screen readers.

### JaliParts

*type*, from `jali-layout/react`

```ts
interface JaliParts {
  activity?: ComponentType<ActivityMarkProps>;
}
```

Parts of Jali's an app draws in Jali's place (`<JaliRoot parts>`). `activity`: each pane's activity mark, wherever Jali would draw its own.

### ActivityMarkProps

*type*, from `jali-layout/react`

```ts
interface ActivityMarkProps {
  activity: Exclude<PaneActivity, "idle">;
  label: string;
  shape: boolean;
}
```

What an app's activity mark is given: the pane's activity, its words ("Working", in the instance's `messages`), and `shape`, `true` on the shelf and the "N folded" chip, where a mark is a shape as well as a colour, never colour alone.

### IconButton

*component*, from `jali-layout/react`

```ts
<IconButton label="Copy link" onClick={copy}>{icon}</IconButton>
```

A button that is only an icon, drawn as Jali's header buttons are (the `iconButton` part, `.jali-icon-btn`): for your top bar, a pane's own controls or a sheet's close, so they match the instance in every theme. It is held down like Jali's controls (`data-pressed`) inside an instance.

```tsx
import { IconButton, JaliRoot } from "jali-layout/react";
import { GearSixIcon } from "@phosphor-icons/react";

<IconButton label="Settings" onClick={() => jali.dialogs.openSettings()}>
  <GearSixIcon size={16} aria-hidden />
</IconButton>;
```

**Props**

- **`label`** (`string`, required): What it does, in words: its accessible name, and its tooltip unless `title` gives another.

- **`children`** (`ReactNode`, required): The icon, with `aria-hidden`.

- **`title`** (`string`): The tooltip, when it should say more than the name ("Copy link (⌘L)").

- **`className`** (`string`): Added after `jali-icon-btn`, for your own rules.

- **`type`** (`"button" | "submit" | "reset"`): The button's type.

- **`...rest`** (`ButtonHTMLAttributes<HTMLButtonElement>`): Every other prop of a `<button>` (`onClick`, `disabled`, `aria-pressed`, `ref`), passed on.

### Menu

*component*, from `jali-layout/react`

```ts
<Menu at={{ x, y }} onClose={close} aria-label="Row actions">{items}</Menu>
```

A menu of your own that works as Jali's do (APG menu), for a list row's Open beside, Peek and the like: focus goes to its first item as it opens; ↓ ↑ move, wrapping, Home and End go to the ends, a letter goes to the next item that starts with it; Enter or Space chooses; Esc closes it and gives focus back; Tab or a press outside closes it. With `at`, it opens at that point in Jali's layer, over the panes and in the instance's theme, kept inside the window. Inside `<JaliRoot>` only.

Its items are yours: elements with `role="menuitem"` (or `menuitemcheckbox`) and `tabIndex={-1}`, which close it in their own click. To draw it as Jali's menus are drawn, give it `className="jali-tab-menu"` and each item `className="jali-tab-menu-item"`, with its name in a `.jali-tab-menu-title` and its keys in a `kbd.jali-menu-keys` (see [Parts](parts.md)).

```tsx nocheck
import { Menu } from "jali-layout/react";

{at && (
  <Menu at={at} onClose={() => setAt(null)} className="jali-tab-menu" aria-label="Row actions">
    <button type="button" role="menuitem" tabIndex={-1} className="jali-tab-menu-item" onClick={() => { setAt(null); openBeside(row); }}>
      <span className="jali-tab-menu-title">Open beside</span>
      <kbd className="jali-menu-keys">{keyHint("Alt+Enter")}</kbd>
    </button>
  </Menu>
)}
```

**Props**

- **`at`** (`MenuAt`): Where it opens, in client pixels: the pointer, or under a control. With `end: true`, `x` is where it ends. Without it, it renders where it is, placed by your CSS.

- **`onClose`** (`(refocus: boolean) => void`, required): Close it. `refocus` is `true` for Esc and Tab, where focus should go back to what opened it, and `false` for a press outside.

- **`initial`** (`(items: HTMLElement[]) => HTMLElement | undefined`): The item that has focus as it opens. Default: the first.

- **`trigger`** (`RefObject<HTMLElement | null>`): The control that opens it, so a press there is that control's toggle rather than a press outside.

- **`...rest`** (`HTMLAttributes<HTMLDivElement>`): Every other prop of a `<div>` (`className`, `aria-label`), passed on.

### MenuProps

*type*, from `jali-layout/react`

```ts
interface MenuProps extends HTMLAttributes<HTMLDivElement> { at?: MenuAt; onClose(refocus: boolean): void; initial?(items: HTMLElement[]): HTMLElement | undefined; trigger?: RefObject<HTMLElement | null> }
```

The props of `Menu`.

### MenuAt

*type*, from `jali-layout/react`

```ts
interface MenuAt { x: number; y: number; end?: boolean }
```

Where a `Menu` opens: a point in client pixels; with `end`, `x` is where the menu ends rather than starts (right to left, it is the other way round).

### IconButtonProps

*type*, from `jali-layout/react`

```ts
interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> { label: string; children: ReactNode }
```

The props of `IconButton`.

### JaliRootProps

*type*, from `jali-layout/react`

```ts
interface JaliRootProps extends HTMLAttributes<HTMLDivElement> {
  jali: Jali; children?: ReactNode; overlays?: ReactNode;
  settingsExtra?: ReactNode; icons?: Partial<JaliIcons>;
  onError?: (error: unknown) => void;
  "aria-label"?: string; "aria-labelledby"?: string;
}
```

The props of `JaliRoot`.

### JaliToasts

*component*, from `jali-layout/react`

```ts
<JaliToasts duration={5000} max={3} undoLabel="Undo" label="Notifications" />
```

Built-in, opt-in toast stack for Jali's `toast` events (such as closing or tucking a pane with an Undo button). Render inside `<JaliRoot overlays={<JaliToasts />}>` when your app doesn't wire its own toast library. Styled with Jali's `--jali-*` theme tokens and exposes `.jali-toasts` and `.jali-toast` for custom CSS.

### JaliToastsProps

*type*, from `jali-layout/react`

```ts
interface JaliToastsProps {
  duration?: number; max?: number; undoLabel?: string;
  dismissLabel?: string; label?: string; className?: string;
}
```

The props of `JaliToasts`.

## Icons

**Advanced.** Jali draws its own chrome icons from a map of names (`JaliIcons`), so you can skip this section unless you replace them. Its defaults are in the package (Phosphor's regular weight, copied, so you install no icon library), and `<JaliRoot icons>` replaces any of them. A kind's icon is the kind's own (`definePane({ icon })`). The host's buttons (your top bar, ⌘K, settings, a switcher) are yours and use your icons already. See [Your own icons](../guides/theming.md#your-own-icons).

```ts
 // Jali's icons; icons={...} replaces any of them
 // Jali's full set, to spread under your own
```

### JaliIcons

*type*, from `jali-layout/react`

```ts
type JaliIcons = Record<JaliIconName, JaliIcon>
```

One icon per name Jali draws. `<JaliRoot icons>` takes any part of it; type your own set as `JaliIcons` to have the types check it names every icon.

- **`icons.close`**, `close: JaliIcon`: Close a pane, a tab, the peek and Settings. Default: Phosphor's `X`.

- **`icons.maximise`**, `maximise: JaliIcon`: Maximise a pane. Default: Phosphor's `ArrowsOutSimple`.

- **`icons.restore`**, `restore: JaliIcon`: Restore a maximised pane. Default: Phosphor's `ArrowsInSimple`.

- **`icons.fullScreen`**, `fullScreen: JaliIcon`: Put a pane on the whole screen. Default: Phosphor's `CornersOut`.

- **`icons.exitFullScreen`**, `exitFullScreen: JaliIcon`: Leave full screen. Default: Phosphor's `CornersIn`.

- **`icons.tuck`**, `tuck: JaliIcon`: Tuck a pane into the shelf. Default: Phosphor's `Minus`.

- **`icons.putBack`**, `putBack: JaliIcon`: Put a tucked or folded pane back, on its tab and shelf chip. Default: Phosphor's `ArrowUUpLeft`.

- **`icons.newTab`**, `newTab: JaliIcon`: A tab group's "New tab". Default: Phosphor's `Plus`.

- **`icons.more`**, `more: JaliIcon`: The tab-overflow menu's button. Default: Phosphor's `CaretDown`.

- **`icons.menu`**, `menu: JaliIcon`: The ⋯ button in a pane's header, which opens the pane's menu. Default: Phosphor's `DotsThree`.

- **`icons.popOut`**, `popOut: JaliIcon`: The Pop out button, when a pane's `buttons` include it (Bring back while popped out). Default: Phosphor's `PictureInPicture`.

- **`icons.current`**, `current: JaliIcon`: The shown tab in the tab-overflow menu. Default: Phosphor's `Check`.

- **`icons.fold`**, `fold: JaliIcon`: Marks a folded pane: the strip's **N folded** chip, and the tab of a folded pane while it is shown. Default: Phosphor's `ArrowsInLineHorizontal`.

- **`icons.grip`**, `grip: JaliIcon`: The drag handle on a pane's header. Default: Phosphor's `DotsSix`.

- **`icons.follow`**, `follow: JaliIcon`: A linked pane's toggle while it follows (**Following**). Default: Phosphor's `LinkSimpleHorizontal`.

- **`icons.keep`**, `keep: JaliIcon`: A kept pane's toggle (**Kept**). Default: Phosphor's `AnchorSimple`.

- **`icons.pin`**, `pin: JaliIcon`: A pinned tab's mark. Default: Phosphor's `PushPin`.

- **`icons.activityError`**, `activityError: JaliIcon`: The cross in an error activity mark (8px). Default: Phosphor's `X, bold`.

- **`icons.defaultKind`**, `defaultKind: JaliIcon`: A kind without an icon. Default: Phosphor's `Browser`, a pane with its title bar.

- **`icons.openBeside`**, `openBeside: JaliIcon`: The peek's "Open beside". Default: Phosphor's `SidebarSimple, mirrored`.

- **`icons.addToTabs`**, `addToTabs: JaliIcon`: Each group in the "Add to tabs of…" chooser. Default: Phosphor's `Stack`.

- **`icons.singleView`**, `singleView: JaliIcon`: A curated page's "Single view". Default: Phosphor's `Square`.

- **`icons.splitView`**, `splitView: JaliIcon`: A curated page's "Split view". Default: Phosphor's `SquareSplitHorizontal`.

- **`icons.back`**, `back: JaliIcon`: "Back to" the curated page. Default: Phosphor's `ArrowUUpLeft`.

- **`icons.reset`**, `reset: JaliIcon`: Reset a curated page's layout. Default: Phosphor's `ArrowCounterClockwise`.

- **`icons.dropLeft`**, `dropLeft: JaliIcon`: A drop that puts the pane left of its target. Default: Phosphor's `ArrowLeft`.

- **`icons.dropRight`**, `dropRight: JaliIcon`: A drop to the right. Default: Phosphor's `ArrowRight`.

- **`icons.dropTop`**, `dropTop: JaliIcon`: A drop above. Default: Phosphor's `ArrowUp`.

- **`icons.dropBottom`**, `dropBottom: JaliIcon`: A drop below. Default: Phosphor's `ArrowDown`.

- **`icons.dropSwap`**, `dropSwap: JaliIcon`: A centre drop that swaps the two panes. Default: Phosphor's `ArrowsLeftRight`.

- **`icons.dropTab`**, `dropTab: JaliIcon`: A centre drop that adds the pane as a tab. Default: Phosphor's `PlusSquare`.

### JaliIconName

*type*, from `jali-layout/react`

```ts
type JaliIconName = "close" | "maximise" | "restore" | … | "dropTab"
```

The names above.

### JaliIcon

*type*, from `jali-layout/react`

```ts
type JaliIcon = ComponentType<JaliIconProps>
```

An icon Jali can draw: any component that takes `JaliIconProps`. Also the type of a kind's `icon`.

### JaliIconProps

*type*, from `jali-layout/react`

```ts
interface JaliIconProps {
  size?: number;
  className?: string;
  "aria-hidden"?: boolean;
}
```

What Jali passes an icon: its default size in pixels, the class that sizes it from its place's token (`--jali-icon-header`, `-tab`, `-menu` or `-shelf`; put it on the icon's element), and `aria-hidden` (a label always sits beside it, or on its button).
