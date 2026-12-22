# Theme and words

Change colours, icons and labels. Add a dark theme or translate the controls.

**New in 0.4.0:** the dock, floating pane and Lite stylesheets. [Check your version](../get-started/upgrading.md).

Change colours and spacing with [CSS tokens](#set-tokens-by-hand). A single `--jali-*` variable updates every part that uses it. To target a specific element, [style a part](#style-the-parts). Jali puts its styles in the `jali` layer so you can override them without `!important`.

For app-wide changes, see [dark mode](#dark-mode), [Tailwind](#from-your-tailwind-theme), [custom icons](#your-own-icons) and [translation](#translate-jali).

[Edit the theme in Playground](https://jali.ramizrahman.com/apps/playground/?example=theme). Open `app.css` to change the accent.

## Load the styles

```ts
import "jali-layout/styles.css";
```

This brings Jali's default theme and the panes' styles. It is plain CSS: no Tailwind or build step needed. From a stylesheet, `@import "jali-layout/styles.css";` does the same, as the next section does; it works in Vite and any bundler that reads a package's `exports`. To ship only the styles you use, import `jali-layout/base.css` (core theme, panes, tabs, dividers and strips) alongside any optional sheets you need: `dialogs.css` (palette, Settings, chooser and discard confirmation), `shelf.css` (`<Shelf />`), `page.css` (curated pages) and `popout.css` (`popOut()`). Import `docks.css` (`docks()`) and `floats.css` (`floats()`) beside either one when you use them. Lite needs only `lite.css`, and [reads the same tokens](../get-started/quickstart.md#colours). `theme.css` and `tailwind.css` import the same way.

## The layer line

Cascade layers are ordered by where each name first appears. Declare yours, with `jali` among them, before Jali's CSS loads. The surest way is one stylesheet that starts with the layer line and then imports Jali:

`src/app.css`

```tsx
/* app.css, the one stylesheet your app imports. The layer line comes first, before Jali's CSS is loaded. */
@layer base, jali, components;
@import "jali-layout/styles.css";
@import "./teal.css";

@layer base {
  html,
  body,
  #root {
    height: 100%;
    margin: 0;
  }
  body {
    background: var(--jali-canvas);
    color: var(--jali-text);
    font-family: var(--jali-font);
  }
}
```

Import only `app.css` from your code. Rules in a layer after `jali` (here `components`) beat Jali's at any specificity. Rules in a layer before it (`base`, for page resets) lose to Jali's, so a reset like `button { font: inherit }` can't undo Jali's type sizes. Jali's root is a flex column that fills its box. So a rule that lays out the element you pass `className` to, such as a grid of top bar, panes and status line, belongs in a layer after `jali`, or outside any layer.

> **Warning: Order matters.** If Jali's CSS loads first, `jali` becomes the first layer, and every layer you name after it beats Jali, resets included.

## Set tokens by hand

Set any public token on `:root`, or on any element to theme just that part of the page: an element around Jali's root, or the root (`[data-jali]`) itself. Jali declares each token once, on the root, with zero specificity, so your declaration wins in any order, and it still wins inside a `.dark` or `.light` element below it.

The tokens you are most likely to change:

| Token | Used for |
|---|---|
| `--jali-accent` | The focused pane's edge, the selected tab, primary buttons, drop previews |
| `--jali-accent-soft`, `--jali-on-accent` | Soft fills behind accented things; text on the accent |
| `--jali-canvas` | Behind the panes |
| `--jali-surface`, `--jali-surface-raised` | Panes; menus and dialogs |
| `--jali-border`, `--jali-border-strong`, `--jali-control` | Lines between things; the edges of buttons and inputs |
| `--jali-text`, `--jali-text-muted`, `--jali-text-subtle`, `--jali-text-faint` | Text, from strongest to faintest |
| `--jali-pane-border`, `--jali-pane-border-focused`, `--jali-pane-shadow`, `--jali-pane-shadow-focused` | A pane's edge and shadow, at rest and focused. Set them once and the focused pane, a maximised one and a drag follow, with no rule for `[data-focused]` of your own |
| `--jali-working`, `--jali-live`, `--jali-blocked`, `--jali-failed` | A pane's activity marks: working, live, needs-you and error (the rename field's error too). See [Activity marks](#activity-marks) |
| `--jali-done` | A finished state, for status marks of your own. A pane's activity has none |
| `--jali-radius`, `--jali-radius-control`, `--jali-radius-menu`, `--jali-radius-chip` | Corners of panes, controls, menus and the small things in headers, tabs and chips. Every corner reads one of them (a dialog is 1.2 × `--jali-radius`, rounded to a whole pixel), so setting all four to `0` or `2px` squares everything Jali draws |
| `--jali-dialog-padding` | The space inside a dialog, between its edge and its content |
| `--jali-z-fullscreen`, `--jali-z-menu`, `--jali-z-dialog` | What sits above what: a pane in full screen (50), menus (60) and dialogs (100). Raise them when your own navbar or modals sit higher |
| `--jali-font`, `--jali-font-mono` | Type |
| `--jali-text-xs`, `--jali-text-sm`, `--jali-text-md`, `--jali-text-lg`, `--jali-tracking` | The type scale every part reads (11, 12, 13 and 14px by default), and letter spacing. A wider face needs only these, not a size per part |
| `--jali-icon-header`, `--jali-icon-tab`, `--jali-icon-menu`, `--jali-icon-shelf` | Icon sizes by place: a pane's header, a tab, menus, shelf chips. They size your own `icons` too, as long as your icon applies the `className` Jali passes it (Phosphor's, Lucide's and most sets' do) |
| `--jali-tab-min` | The narrowest a tab gets in a strip too short for every title, before the strip scrolls (6rem): see [Tab widths](#tab-widths) |

Every token, with its light and dark values, is in the [Tokens reference](../reference/tokens.md).

## Spacing

The space between panes is an option, because the layout measures with it: `createJali({ gap: 3 })` (6px by default). The space between Jali's outer edges and its panes defaults to `gap`, and can be set independently with `inset` (`createJali({ inset: 0 })` for flush app frames). Jali writes them on its root as `--jali-gap` and `--jali-inset`, so your own bars can line up with the panes (`padding-inline: var(--jali-inset)`).

The accent's tints (`--jali-accent-weak`, `--jali-accent-mid`, `--jali-drop` and the focus ring) are mixed from `--jali-accent` on each instance's root. Change the accent and they follow, on the whole page or on one instance. For one instance, set it on an element around `<JaliRoot>`. The palette, the other dialogs and the tab menus render in a layer beside Jali's root (`[data-jali-layer]`), not inside it, so an accent set on the root itself reaches the panes but not them.

## Example: retheme to teal

Jali's default accent is indigo. Here it is teal, with a lighter teal in dark mode:

`src/teal.css`

```tsx
/* Teal for Jali, in light and dark. Plain CSS in your app's stylesheet. */

/* Once, on the root. light-dark(light, dark) picks a side wherever the token is used: dark when the system asks for it,
   or inside a .dark or data-theme="dark" element, and light inside a .light or data-theme="light" one. */
:root {
  --jali-accent: light-dark(
    #0f766e,
    #2dd4bf
  ); /* focus edge, selected tab, primary buttons, drop preview */
  --jali-accent-soft: light-dark(#e6f4f1, #123b37); /* soft fills behind accented things */
  --jali-on-accent: light-dark(#ffffff, #042f2e); /* text on the accent */
  --jali-brand: light-dark(#115e59, #5eead4);
}
```

`light-dark(light, dark)` gives a token both values at once (Baseline 2024: Chrome 123, Firefox 120, Safari 17.5). The browser picks one wherever the token is used, by that element's `color-scheme`, which Jali sets for each theme scope (below). A token with one value, such as `--jali-accent: #0f766e`, is the same in light and dark.

## Dark mode

Jali's default palette switches to dark (Jali sets `color-scheme: dark`, and every default is a `light-dark()` pair):

- when the system prefers dark, unless the page or a parent says light (`.light` or `data-theme="light"`);
- inside a `.dark` element or a `data-theme="dark"` one, whatever the system says.

A theme scope switches only Jali's defaults. A token you set yourself, on `:root` or any element above the scope, is kept inside it. If your app sets `color-scheme` itself, Jali's defaults follow yours.

Jali also has its own theme setting (System, Light or Dark, in its settings panel), and a started instance writes the result to `data-theme` on `<html>` (unless it was made with `pageTheme: false`). It writes the same on Jali's root (`[data-jali]`) and dialog layer (`[data-jali-layer]`), so a rule can follow the theme inside Jali without reaching for `<html>`. That matters for what `light-dark()` can't switch, such as an image: `[data-jali][data-theme="dark"] .grain { background-image: url(grain-dark.svg); }`. The copy is not a theme scope of its own: whatever sits between `<html>` and Jali's root still decides Jali's colours. If your app has its own light and dark switch, do one of two things. Pass the choice to Jali as well, so the two never disagree. Or make the instance with `pageTheme: false`, so it never writes `data-theme` (on `<html>`, its root or its layer) and follows your scopes:

`src/theme.ts`

```tsx
import type { ThemeChoice, Jali } from "jali-layout";

/**
 * Your app's own light/dark switch. Jali has a theme setting too (System, Light or Dark in its settings panel), and
 * writes the result to data-theme on <html>. Pass your choice to it, so both always agree.
 */
export function setTheme(jali: Jali, theme: ThemeChoice) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  jali.actions.changeSettings({ theme });
}
```

For a dark-first app, give Jali its first theme with `createJali({ settings: { theme: "dark" } })`. A person who has never chosen gets it; once they choose a theme in the settings panel, their choice is saved and wins.

## From your Tailwind theme

If your app uses Tailwind, import the bridge after Jali's styles. It points Jali's tokens at your theme's variables:

`src/app.css`

```tsx
/* app.css: the stylesheet Tailwind builds. */
@layer theme, base, jali, components, utilities;
@import "tailwindcss";
@import "jali-layout/styles.css";
@import "jali-layout/tailwind.css";

/* Your theme. Jali reads these names (the same ones Chakni reads), each with a fallback to its own default. */
@theme {
  --color-primary: #0f766e;
  --color-primary-foreground: #ffffff;
  --color-card: #ffffff;
  --color-border: #e4e4e7;
  --radius-card: 0.75rem;
}
```

The bridge reads these names, each falling back to Jali's own value when your theme doesn't define it. They are the names Chakni reads too, so an app themed for Chakni gets Jali in the same theme.

| Your theme | Jali token |
|---|---|
| `--color-background` | `--jali-canvas` |
| `--color-card`, `--color-popover` | `--jali-surface`, `--jali-surface-raised` |
| `--color-border`, `--color-input` | `--jali-border`, `--jali-border-strong`, `--jali-control` |
| `--color-foreground`, `--color-muted-foreground` | `--jali-text`, `--jali-text-subtle`, `--jali-text-faint` |
| `--color-muted` | `--jali-hover` |
| `--color-primary`, `--color-primary-subtle`, `--color-primary-foreground` | `--jali-accent`, `--jali-accent-soft`, `--jali-on-accent` |
| `--color-destructive` | `--jali-failed` |
| `--color-ring`, `--color-focus-ring` | the focus ring |
| `--radius-card`, `--radius-control`, `--radius-sm`, `--radius-md`, `--radius-lg` | the radii |
| `--font-sans`, `--font-mono` | `--jali-font`, `--jali-font-mono` |

Your theme's variables switch with your dark mode, so Jali follows. To follow a variable your theme sets again inside a `.dark` element, the bridge declares Jali's tokens again on each theme scope (`.light`, `.dark`, `[data-theme]`). So with the bridge, theme Jali through your theme's variables, or set a `--jali-*` token on the scope element itself. Tailwind drops theme variables that nothing uses; the bridge uses these, so keep it in the stylesheet Tailwind builds, or mark the theme `@theme static`.

## Style the parts

Every class Jali renders starts with `jali-`, so none collide with yours. [Parts](../reference/parts.md) lists the parts you may rely on and the attributes that carry their state. For example, a pane is `.jali-pane` with `data-kind` and `data-focused`, and a tab is `.jali-tab` with `aria-selected`, `data-pinned` and `data-folded`. State is always an attribute, never a class. Only the listed parts and the tokens are stable: anything not listed there, including the elements inside a part (`.jali-pane-actions button`), is Jali's own and may change.

`src/parts.css`

```tsx
/* Rules in a layer after "jali" beat Jali's own, at any specificity, without !important. */
@layer components {
  /* Each part says its state in attributes. */
  .jali-pane[data-focused] {
    box-shadow: 0 0 0 2px var(--jali-accent);
  }
  .jali-pane[data-kind="ticket-note"] {
    background: var(--jali-accent-soft);
  }
  .jali-tab[aria-selected="true"] {
    font-weight: 600;
  }
  .jali-tab[data-folded] {
    font-style: italic;
  }
  [data-drop-zone]::after {
    border-style: dashed;
  }
}
```

With Tailwind, put rules like these in your stylesheet, in a layer after `jali`. Jali's parts don't take class names from your code.

## Tab widths

Three tokens size tabs, each read where it is used, so set them on `:root` or on any element around the panes: `--jali-tab-max-width`, the widest a tab gets (20rem); `--jali-tab-min`, the narrowest it gets in a strip too short for every title, before the strip scrolls (6rem); and `--jali-tab-pinned-width`, the widest a pinned tab gets (12rem). A tab squeezed below its whole title shows the pane's short title, if it has one ([Tab widths and short titles](layouts.md#tab-widths-and-short-titles)).

```css filename="src/app.css"
:root {
  /* Short titles here are numbers ("#1024"): room for one and its close button. */
  --jali-tab-min: 4.5rem;
}
```

Set `--jali-tab-min` smaller when your short titles are short, so more tabs fit before the strip scrolls, or larger when a few letters of a title say too little.

## Activity marks

A pane that reports what it is doing (`useActivity`, in [Define a pane kind](pane-kinds.md#what-a-pane-reports)) shows it wherever the pane is named: its header, its tab, the pane switcher, the tab menus and the shelf. After the title it is a small dot in the activity's colour. An error draws no dot: the title and the pane's icon take the colour instead, and the title's tooltip says "Error". On the shelf and the "N folded" chip the mark is a shape as well as a colour, so no state is told by colour alone:

| Activity | Colour | On the shelf |
|---|---|---|
| `loading` | `--jali-text-faint` | As `working` |
| `working` | `--jali-working` | A spinning ring |
| `live` | `--jali-live` | A dot in a halo, breathing slowly |
| `needs-you` | `--jali-blocked` | "!" |
| `error` | `--jali-failed` | A cross |

Screen readers hear each state's word ("Working", "Needs you", "Error"), from `messages.pane`.

**To restyle Jali's mark,** change its token, or select on `data-activity`. The pane, its title, its tab, its switcher entry and its menu item carry it, as does the mark itself (`.jali-activity`); the shelf's chip and its shape (`.jali-activity-shape`) carry the shelf's states, where `failed` stands for an error. Every one is listed in [Parts](../reference/parts.md).

```css filename="src/activity.css"
@layer components {
  /* A pane that needs the person: its tab's title too. */
  .jali-tab[data-activity="needs-you"] {
    color: var(--jali-blocked);
  }
}
```

**To draw a mark of your own,** give `<JaliRoot>` a component as `parts.activity`. Jali renders it in its own mark's place, everywhere a mark goes, with the pane's `activity` (never `idle`), its `label` in the instance's words, and `shape`, which is `true` on the shelf and the "N folded" chip, where your mark should be a shape as well as a colour:

```tsx filename="src/App.tsx"
import { JaliRoot, type ActivityMarkProps } from "jali-layout/react";

function ActivityMark({ activity, label, shape }: ActivityMarkProps) {
  // On the shelf, the chip's own name says the state: the mark only shows it.
  if (shape) return <span className="mark-shape" data-state={activity} aria-hidden />;
  return (
    <span className="mark-word" data-state={activity} role="img" aria-label={label}>
      {label}
    </span>
  );
}

export const App = () => <JaliRoot jali={jali} parts={{ activity: ActivityMark }} />;
```

Your mark replaces Jali's dot and shape, not the error's colour: an erroring pane's title still takes `--jali-failed`, so leave it out of your mark or set the token. A mark that throws draws nothing, and the pane goes on.

## Your own icons

Jali comes with its own icons, so you install no icon library for them. They are [Phosphor's](https://phosphoricons.com) in the regular weight, copied into the package. To use your app's own, pass `icons` to `<JaliRoot>`, by name: `close`, `maximise`, `tuck`, `fold` and the rest ([every name](../reference/react.md#icons)). Each is a component that takes `size`, `className` and `aria-hidden`; an icon from Phosphor, Lucide or most other React sets is one. Names you leave out stay Jali's. Put `className` on the icon's own element. It carries the size for the icon's place, so the `--jali-icon-*` tokens size your icons as they do Jali's. `size` is the default size, for an icon that ignores `className`.

`src/App.tsx`

```tsx
import type { Jali } from "jali-layout";
import { JaliRoot } from "jali-layout/react";
import { sprite } from "./my-icons";

// Three of Jali's icons, yours; the rest stay Phosphor's.
const icons = {
  close: sprite("x"),
  maximise: sprite("expand"),
  restore: sprite("collapse"),
};

export function App({ jali }: { jali: Jali }) {
  return <JaliRoot jali={jali} icons={icons} />;
}
```

To replace them all, type your set as `JaliIcons`, and the types tell you when one is missing:

`src/my-icons.tsx`

```tsx
import type { JaliIcon, JaliIcons } from "jali-layout/react";

/** Your design system's icons: one SVG sprite, a symbol per icon. */
export const sprite = (id: string): JaliIcon =>
  function SpriteIcon({ size = 16, className, "aria-hidden": hidden }) {
    return (
      <svg width={size} height={size} className={className} aria-hidden={hidden}>
        <use href={`/icons.svg#${id}`} />
      </svg>
    );
  };

/** Every icon Jali draws, from your set. Leave one out and the type says which. */
export const myIcons: JaliIcons = {
  close: sprite("x"),
  maximise: sprite("expand"),
  restore: sprite("collapse"),
  fullScreen: sprite("fullscreen"),
  exitFullScreen: sprite("fullscreen-exit"),
  tuck: sprite("minus"),
  putBack: sprite("undo"),
  newTab: sprite("plus"),
  more: sprite("chevron-down"),
  menu: sprite("more-horizontal"),
  popOut: sprite("picture-in-picture"),
  current: sprite("check"),
  fold: sprite("fold"),
  grip: sprite("grip"),
  follow: sprite("link"),
  keep: sprite("anchor"),
  pin: sprite("pin"),
  activityError: sprite("x-bold"),
  defaultKind: sprite("square"),
  openBeside: sprite("panel-right"),
  addToTabs: sprite("layers"),
  singleView: sprite("square"),
  splitView: sprite("columns"),
  back: sprite("undo"),
  reset: sprite("rotate-ccw"),
  dropLeft: sprite("arrow-left"),
  dropRight: sprite("arrow-right"),
  dropTop: sprite("arrow-up"),
  dropBottom: sprite("arrow-down"),
  dropSwap: sprite("arrows-left-right"),
  dropTab: sprite("square-plus"),
};
```

A kind's own icon is set on the kind (`definePane("order", { icon })`), and the default for a kind without one is `defaultKind`.

## Your chrome inside `<JaliRoot>`

A top bar or status line you render inside `<JaliRoot>` is yours to style. Mark it `data-jali-chrome`. After a layout change Jali moves keyboard focus back to the focused pane, but not out of an element marked this way, so a person using your top bar stays there.

## Right to left

For Arabic, Hebrew, Persian or Urdu, set `dir="rtl"` on the page (or on an element around Jali's root). Jali reads the direction where it renders and follows it if it changes later, so a language switch needs nothing more.

```html filename="index.html"
<html lang="ar" dir="rtl">
```

Right to left, Jali shows the mirror of the same layout:

- A row starts at the right, so reading order, F6 and "Focus next pane" go from right to left.
- Left and right still mean the screen. "Focus pane left" (⌘K ⌘←) goes to the pane on the left of the screen. A drop on a pane's left edge puts the pane on its left. "Split right" opens the new pane on the right.
- Dividers follow the pointer and the arrow keys, the peek sheet opens on the left, and tab strips, the shelf and menus read from the right.
- The layout and its link are the same in both directions, so a link made in a left-to-right app opens mirrored in a right-to-left one.

To fix the direction instead of reading it, pass `createJali({ dir: "rtl" })`. `<JaliRoot>` then sets `dir` on its own elements, so the styles agree.

Jali's styles use logical properties (`margin-inline-start`, `inset-inline-end`), so they flip with the direction. If you style the parts yourself, do the same.

## Drawing with the tokens on a canvas

A custom property keeps its `light-dark()` pair unresolved: `getComputedStyle(el).getPropertyValue("--jali-text")` returns the string `light-dark(…)`, and a canvas ignores a `fillStyle` it can't parse. To get a colour a canvas can use, let the browser resolve it. Set `color: var(--jali-text)` on an element inside Jali's root and read its computed `color`:

```ts
function resolve(el: HTMLElement, token: string): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${token})`;
  el.appendChild(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
}
```

Resolve again, and redraw, whenever `useJaliTheme()` changes, because the result depends on the theme in force.

## Translate Jali

Show and announce Jali's words in your app's language, or in your own wording, with English as the default.

Every word Jali shows or says can be replaced. That covers what it announces to screen readers, its toasts, the titles and groups of its commands, and the text of its dialogs, tabs, shelf and buttons, including labels, tooltips and placeholders. English is the default.

### Change a few words

Pass `messages` to `createJali`. Give only the words you want to change. Everything else stays English.

`src/jali.ts`

```tsx
import { createJali } from "jali-layout";
import { orderKind, ordersKind } from "../../reference/kinds";

// Only what changes: the rest stays English.
export const jali = createJali({
  panes: [ordersKind, orderKind],
  layout: ordersKind(),
  messages: {
    commands: { close: "Close tab", closeOthers: "Close other tabs" },
    palette: { placeholder: "Search commands…" },
    announcements: { closed: (pane) => `${pane} closed. You can undo this.` },
  },
});
```

The words are grouped by area. The type lists every key, so your editor completes them, and a misspelt key is a type error.

| Area | What it holds |
|---|---|
| `announcements` | What the live region says after a change, and why something did not happen |
| `toasts` | The title and description of each toast (the `toast` event) |
| `commands`, `commandGroups` | Command titles and the groups they are listed under, in ⌘K and `listCommands` |
| `palette`, `chooser`, `confirmDiscard`, `settings` | The command palette, the chooser ("Add to tabs of…", and the words around your items in `jali.dialogs.choose`), "Discard unsaved changes?" and the settings panel |
| `pane`, `tabs`, `shelf`, `peek` | A pane's header, its tabs and their menu, the shelf, the peek sheet |
| `panes`, `page`, `drop` | The panes' region, the pane switcher and the dividers, a curated page's bar and tabs, the label shown while dragging |
| `keys` | Words in printed keys ("Ctrl", "Esc", "Alt-click"), and how a tooltip shows its shortcut |

### Write a full translation

Start from `en`, Jali's English messages, and give the type `Messages`. A `Messages` must have every area and every key. Spread `en` where you have not translated yet. An area you write out without spreading `en` (`palette` below) must list every key: one you missed is a type error, and so is one a later version of Jali adds.

`src/jali-fr.ts`

```tsx
import { en, type Messages } from "jali-layout";

// A full translation is a `Messages`: leave out a key and the typecheck says which.
export const fr: Messages = {
  ...en,
  announcements: {
    ...en.announcements,
    closed: (pane) => `${pane} fermé · annulation possible`,
    // Plurals are the translation's own: a count comes in as a number.
    discarded: (count) =>
      count === 1 ? "Modifications abandonnées" : `Modifications abandonnées dans ${count} volets`,
    // Directions come in as values ("top", "left"), so the words and their order are yours.
    moved: (pane, edge) =>
      `${pane} déplacé ${{ top: "vers le haut", bottom: "vers le bas", left: "à gauche", right: "à droite" }[edge]}`,
  },
  commands: { ...en.commands, close: "Fermer le volet", focusDirection: (d) => `Volet ${d}` },
  palette: {
    label: "Commandes",
    placeholder: "Tapez une commande…",
    listLabel: "Commandes",
    empty: (query) => `Aucune commande ne correspond à « ${query} ».`,
  },
  // A message with a bold part returns its parts in order: put the bold part where French needs it.
  confirmDiscard: {
    ...en.confirmDiscard,
    title: "Abandonner les modifications ?",
    item: (pane, what, bold) => [bold(pane), " : ", what],
  },
  keys: { ...en.keys, ctrl: "Ctrl", escape: "Échap", space: "Espace" },
};
```

### Values, plurals and word order

A message that needs values is a function: a pane's title, a count, a direction, a key. You write the whole sentence, so you choose the word order and the plural form. Jali never joins translated pieces itself.

- Counts come in as numbers, as in `discarded(count)` and `backToPage(page, count)`.
- Directions come in as values (`"top"`, `"left"`), as in `moved(pane, edge)`.
- Keys come in already printed for the platform, as in `keys.withKeys(label, keys)`, which turns "Put back" and "⌘K ⌘]" into "Put back · ⌘K ⌘]".
- A message with a bold part takes `bold` and returns its parts in order, as in `confirmDiscard.item(pane, what, bold)` and `chooser.heading(pane, bold)`.

### Pick the language

The words belong to the instance: choose them when you call `createJali`. To change language, make the instance again with the new words.

`src/App.tsx`

```tsx
import { createJali } from "jali-layout";
import { JaliRoot } from "jali-layout/react";
import { orderKind, ordersKind } from "../../reference/kinds";
import { fr } from "./french";

// Pick the words when the instance is made: they are part of it, like its keys.
const jali = createJali({
  panes: [ordersKind, orderKind],
  layout: ordersKind(),
  messages: navigator.language.startsWith("fr") ? fr : undefined,
});

export const App = () => <JaliRoot jali={jali} />;
```

Read them back from `jali.messages`, for example to word your own toasts or menus the same way.

### What stays yours

Some words come from your app, so Jali shows them as you give them:

- Pane titles (`definePane`'s `title`) and preset labels.
- A curated page's name, view labels, and `itemNoun` (`definePage`).
- The free layout's name (`createJali({ name })`), when you give one.
- Your own commands and the commands a pane adds with `useCommands`.

Two things are not translated. The Mac's key symbols (⌘, ⌥, ⇧, ↵, the arrows) are symbols, not words. Errors and console warnings meant for developers stay in English.

`keyHint` prints English key words unless you pass words as their third argument (`keyHint("Alt+Enter", platform, fr.keys)`). `jali.keymap.label(id)` and `jali.keymap.format(seq)` use the instance's own words.

## Use Jali with Chakni

Share one theme between Jali and Chakni, its sister library for collections.

Chakni is Jali's sister library for collections, such as lists and tables. Jali lays out the panes around them. The two meet in the **theme**. Neither package imports the other.

A list inside a pane tells Jali its current item with `select(ref)`, and `peek(ref)` shows an item in the peek sheet: see [Define a pane kind](pane-kinds.md).

### One theme for both

Jali's Tailwind bridge reads the token names Chakni reads: `--color-primary`, `--color-card`, `--color-border`, `--radius-card` and the rest. Import it, and an app themed for Chakni gets Jali in the same theme:

```css
@layer theme, base, jali, components, utilities;
@import "tailwindcss";
@import "jali-layout/styles.css";
@import "jali-layout/tailwind.css";
```

Jali's dark mode also follows Chakni's `.dark` and `.light` classes. See [Theming](theming.md).

## Next

- [Fit Jali into your app](your-app.md): your own chrome around the panes.
- [Tokens](../reference/tokens.md) and [Parts](../reference/parts.md): every token and every styling hook.
