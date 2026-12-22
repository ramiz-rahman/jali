import type { Allow } from "./actions/allow";
import type { PhoneOptions, Preset } from "./env";
import type { NoRoom } from "./actions/open";
/**
 * `createJali`: one call from pane kinds and a layout to an instance that is ready to render.
 *
 *   const jali = createJali({
 *     panes: [orders, order, customer],
 *     layout: row(orders(), order({ id: 1 })),
 *   });
 *
 * The instance reads its address, fits its first layout and is ready before the first render. `<JaliRoot>` (or
 * `jali.start()` without React) starts its keys, Back and Forward, theme and saving.
 */
import type { TabMenu } from "./commands/tab-menu";
import { boot } from "./boot";
import type { KeyboardOptions } from "./commands/keymap";
import type { Command } from "./commands/registry";
import { copyIn } from "./state/ingress";
import { toLayout, type LayoutInput } from "./layout/build";
import type { Direction } from "./layout/types";
import { createPaneKinds, type PaneKinds } from "./kinds/registry";
import { type PaneErrorInfo, type PaneKindBase, type RefOf } from "./kinds/define";
import { browserStorage, memoryStorage, type StoragePort } from "./ports";
import type { PageBase } from "./page/definition";
import type { BeforeClose } from "./state/commit/outcome";
import type { Jali, PageOf } from "./state/instance";
import { createJaliStore, type EnvOptions, type StoreOptions } from "./state/store";
import { type UiState, type UrlWriter } from "./state/types";
import type { Feature } from "./features/feature";
import { warnUnknown } from "./dev-options";
import type { MessageOverrides } from "./state/messages";
import type { Settings } from "./state/settings";
import { SERVER_AREA } from "./tokens";

/** A layout the person can switch to from ⌘K ("Layout: Triage"), and "Reset layout" rebuilds. */
export interface PresetOptions {
  id: string;
  label: string;
  /** The layout, or a function that builds it each time it is chosen. */
  layout: LayoutInput | (() => LayoutInput);
  /**
   * The layout the person left this preset in, if the app kept one (from `getLayout()`, or `on("layout")`).
   * Choosing the preset, from a button, ⌘K or a key, shows it instead of `layout`, so each preset comes back as it
   * was arranged. "Reset layout" (`resetLayout`) builds `layout`. A saved layout that names a kind this instance
   * no longer has is ignored.
   */
  saved?: () => LayoutInput | undefined;
  /**
   * The id of the pane people start in: it has focus when the preset opens, and it is the pane a phone shows. Default:
   * the first pane. An id the layout doesn't have (a saved layout that dropped it) falls back to the first pane.
   */
  focus?: string;
}

export interface JaliOptions<
  D extends PaneKindBase = PaneKindBase,
  L extends PaneKindBase = D,
  P extends PageBase<any, any> | null | undefined = PageBase | null | undefined, // eslint-disable-line @typescript-eslint/no-explicit-any
> {
  /** The kinds of pane this instance can show. */
  panes: readonly D[] | PaneKinds<D>;
  /** The layout it opens on. Give this or `presets`. */
  layout?: LayoutInput | undefined;
  /** Layouts to start from, in menu order. The first is the one it opens on, unless `preset` names another. */
  presets?: readonly PresetOptions[];
  /** The preset it opens on. Default: the first. */
  preset?: string;
  /** What Split and "New tab here" open until the person chooses what to show. Without one there is no Split. */
  launcher?: L;
  /** A curated page this instance can show (one item, with its views as tabs): `jali.page` then has its actions. */
  page?: P;
  /** The app's name for the free layout (where the person arranges panes), in commands such as "Open Data Studio"
   *  on a curated page. Default: none, and the command says "Leave Loan review" instead. */
  name?: string;
  /**
   * What the instance does beyond laying out panes, each a value from its own module, so an app ships only what it
   * uses: `[urlSync(), palette(), settings(), chooser(), rename({ run })]`, or `defaultFeatures()` from
   * `jali-layout/features` for all of Jali's usual ones at once. Default: none (no address, no palette, no Settings).
   */
  features?: readonly Feature[];
  /** A writer of your own for the address (a router's), in place of `urlSync()`: it writes, and Jali reads nothing
   *  back. Most apps give `urlSync({ location })` instead. */
  url?: UrlWriter;
  /** What a person keeps on this device (settings, pane state, sizes): localStorage under this prefix, or a port.
   *  Default: the instance's `id` ("jali") in a browser, so two instances never overwrite each other; memory
   *  elsewhere. */
  storage?: string | StoragePort;
  /** Prefix for DOM ids. Give each instance on one page its own. Default "jali". */
  id?: string | undefined;
  /** Set the page's theme (`data-theme` on `<html>`) from the person's setting. Default true; false when the
   *  instance sits inside a page that has its own theme. */
  pageTheme?: boolean;
  /** Your own commands: listed in ⌘K after Jali's, each with its own `keys` and a `disabled` check if it needs one
   *  (`{ id: "app.refresh", title: "Refresh data", group: "App", keys: "Mod+K Mod+U", run: () => refetch() }`).
   *  `keyboard.keymap` rebinds or unbinds them like Jali's. One with one of Jali's ids replaces Jali's command, in ⌘K
   *  and on its keys (Jali's own buttons and menus still run Jali's action). */
  commands?: readonly Command[];
  /**
   * Jali's keys: which it takes, what they are bound to, and which the app keeps.
   *
   *  - `scope`: `"page"` (default) takes every key on the page; `"local"` only keys from inside this Jali (and keys
   *    on the page's body while it was the last one used), for two on one page or Jali inside a larger app.
   *  - `keymap`: rebind or unbind commands, `{ "pane.zoom": "Mod+K Mod+Enter", "pane.close": null }`.
   *  - `prefix`: the first step of Jali's two-step keys, and its palette's key. Default "Mod+K". Move it when the app
   *    owns ⌘K: `"Mod+J"` makes "Restore last closed pane" ⌘J ⌘Z.
   *  - `reserved`: keys the app uses for itself (`["Mod+K", "Mod+/"]`). Jali drops any binding of its own that is one
   *    of them, or starts with one, and reports it to `onInvalid`.
   *  - `platform`, `onInvalid`, `words`: the keymap's platform, how a refused binding is reported (default:
   *    `console.warn`), and the words printed keys use.
   */
  keyboard?: KeyboardOptions;
  /** The reading direction. Default: the page's (the computed `direction` where the instance is rendered, so
   *  `<html dir="rtl">` is enough), followed when it changes. Give one to fix it: `<JaliRoot>` then sets `dir` on its
   *  elements, so the styles agree. Right to left, a row starts at the right; the layout and its links are the same. */
  dir?: Direction;
  /**
   * What the panes are to assistive technology. Default `"region"`: a `<section>` labelled "Panes", which sits inside
   * your page's own `<main>`. `"main"` renders the page's `<main>` instead: use it when Jali is the whole app and your
   * page has no `<main>` of its own (a page should have one).
   */
  landmark?: "region" | "main";
  /**
   * The instance's name for assistive technology, when a page has more than one instance: its landmark is named
   * this instead of "Panes", and each of Jali's landmarks inside it adds it ("Orders, Sales"), so no two instances
   * repeat a landmark. Default: none, and the names are Jali's own.
   */
  label?: string;
  /**
   * The gap between panes, in CSS pixels. Default 6 (`GAP`). The layout measures with it, and `<JaliRoot>` writes it
   * on its root as `--jali-gap`, so styles that read the variable agree with where the panes are.
   */
  gap?: number;
  /**
   * The space between the workspace's outer edges and its panes (and docks), in CSS pixels. Default: `gap`. Set `0`
   * when the host app draws its own frame (sidebar, top bar, status bar) so panes sit flush with the frame while
   * keeping `gap` between them. Written on the root as `--jali-inset`.
   */
  inset?: number;
  /** A fixed size instead of the window's (tests, server rendering). */
  size?: { width: number; height: number };
  /** `false` leaves DOM focus alone (tests, an instance that is never shown). Default true. */
  moveFocus?: boolean;
  /**
   * Asked before a change removes panes or makes them show another object: a close, close others, a preset,
   * `setLayout`, Back and Forward, a pane showing something else. `true` lets it happen, `false` keeps the panes; a
   * promise holds the change until it answers (the action returns `reason: "pending"`). Jali's own "Discard unsaved
   * changes?" comes after a yes, when a pane still reports unsaved work (`useUnsaved`). Nothing of the change is
   * written while the guard decides, so an action the guard runs meanwhile happens at once, with its real result; the
   * change is then worked out again against the state that leaves, and unsaved work reported meanwhile is asked
   * about. A guard that destroys the instance makes the change `"unavailable"`.
   */
  beforeClose?: BeforeClose;
  /**
   * `false`: the app asks about unsaved work itself, usually from `beforeClose`. Panes still report it with
   * `useUnsaved` and show the unsaved mark, but Jali never asks "Discard unsaved changes?" and doesn't hold the page's
   * unload. Default true.
   */
  confirmDiscard?: boolean;
  /**
   * Your items for a tab's menu (right-click, Shift+F10 or the menu key on a tab), after Jali's own (close, move,
   * split, maximise). Called as the menu opens, with the tab's pane; return `undefined` or `[]` for none.
   * `(pane) => [{ id: "duplicate", title: "Duplicate", run: () => duplicate(pane.ref) }]`.
   */
  tabMenu?: TabMenu;
  /**
   * Phones: below `phone.below` pixels of instance width (default 600), the instance shows one pane at a time,
   * with a switcher, whatever the panes' minimums. Its layout, address and history don't change; widen it and the
   * arrangement comes back. `{ below: 0 }` switches only when even one pane can't fit.
   */
  phone?: PhoneOptions;
  /**
   * What a link opened beside its source (`openBeside`) does when there is no room for it. Default `"show"`: it
   * shows. The panes in least use fold to make room; where even it and its source can't fit side by side, it is the
   * front tab of its source, focused. On a phone, it is the pane shown. `"fold"`: it folds into a tab behind its source
   * at once, and the person stays on the source, to open the next link from it. One link can say otherwise:
   * `openBeside(ref, { noRoom: "fold" })`.
   */
  noRoom?: NoRoom;
  /**
   * What may happen to panes, beside each kind's own `allow`: turn controls off (`{ fullScreen: false }`), turn Pop out
   * off (`{ popOut: false }`, with the `popOut()` feature), and `when` for rules that depend on the layout: `when: ({ action, presetId }) =>
   * !(presetId === "review" && action === "close")`. The actions obey it, whatever asks (a button, a key, ⌘K, a drag,
   * an agent), and the chrome draws only what is allowed. Default: everything (Pop out with its feature).
   */
  allow?: Allow;
  /**
   * The buttons in a pane's header, as shortcuts: everything allowed is in the pane's menu (right-click, ⋯ or
   * Shift+F10) and ⌘K either way. Leave it out for Jali's: Tuck, Maximise, Pop out (where allowed) and Close, with Full screen in Maximise's
   * place on a lone pane. A list replaces them (`["maximise", "close"]`); a function adjusts them
   * (`(defaults) => defaults.filter((b) => b !== "tuck")`). A kind's own `buttons` win over these. `allow` still filters them, and
   * Restore and Exit full screen always show while a pane is maximised or full screen.
   */
  buttons?: import("./present/buttons").PaneButtons;
  /** Settings for a person who has none saved on this device yet: `{ theme: "dark" }` for a dark-first app. Settings
   *  the person changes are saved and win from then on. Default: Jali's (`theme: "system"`, `paneCap: 8`, ...). */
  settings?: Partial<Settings>;
  /** Jali's words in your language, or your own wording: any keys of `Messages`, by area. The rest stay English
   *  (`en`). `{ commands: { close: "Fermer le volet" }, palette: { placeholder: "Rechercher…" } }`. */
  messages?: MessageOverrides | undefined;
  /** Called when a pane's component throws. The pane shows a failed state with Retry and Close; the other panes
   *  carry on. `pane` is the pane's id (null in the peek sheet), `ref` what it was showing. Default: `console.error`
   *  in development. */
  onPaneError?: (error: unknown, info: PaneErrorInfo) => void;
}

declare const process: { env: { NODE_ENV?: string } };

const presetOf = ({ id, label, layout, saved, focus }: PresetOptions): Preset => {
  // Copied now: the app editing its layout later changes no preset.
  const mine = typeof layout === "function" ? layout : copyIn(layout);
  return {
    id,
    label,
    ...(saved ? { saved: copyIn(saved) } : {}),
    ...(focus ? { focus } : {}),
    build: () => toLayout(typeof mine === "function" ? mine() : structuredClone(mine)),
  };
};

/**
 * `JaliOptions` resolved once into the two shapes the store takes: the env's (`EnvOptions`) and its own
 * (`StoreOptions`). Kinds are registered, presets built, the address and storage ports made, and every option that a
 * later step would otherwise check again normalised. Options whose name and meaning are the same pass through as they
 * are.
 */
export function resolveOptions(options: JaliOptions): { env: EnvOptions; store: StoreOptions } {
  const {
    panes,
    launcher,
    layout,
    presets,
    page,
    url,
    features: given = [],
    size,
    moveFocus = true,
    storage: kept,
    landmark,
    label,
    confirmDiscard,
    pageTheme,
    // The store's own. The host's guard is asked once the first layout is in place (`boot` marks the store ready).
    preset,
    id,
    keyboard,
    settings,
    beforeClose,
    ...same
  } = options;
  // One of each: a later one of the same id takes the earlier's place.
  const features = given.filter((f, i) => !given.slice(i + 1).some((g) => g.id === f.id));
  const kinds = "register" in panes ? panes : createPaneKinds([...panes]);
  if (launcher) kinds.register({ ...launcher, transient: true });
  const storage =
    typeof kept === "object"
      ? kept
      : typeof window !== "undefined"
        ? browserStorage(kept ?? id ?? "jali")
        : memoryStorage();
  const rename = features.find((f) => f.env?.rename)?.env?.rename;
  return {
    env: {
      ...same,
      kinds,
      page: page ?? null,
      presets: presets?.map(presetOf) ?? [],
      ...(launcher ? { launcher: launcher.kind } : {}),
      features,
      ...(rename ? { rename } : {}),
      ...(landmark === "main" ? { landmark } : {}),
      ...(typeof label === "string" && label.trim() ? { label: label.trim() } : {}),
      ...(confirmDiscard === false ? { confirmDiscard } : {}),
      ...(pageTheme === false ? { pageTheme } : {}),
    },
    store: {
      preset,
      id,
      keyboard,
      settings,
      beforeClose,
      storage,
      // A writer of the app's own, else the address feature's.
      ...(url && typeof url === "object" && "write" in url
        ? { url }
        : { sync: features.find((f) => f.address)?.address?.(storage) }),
      ...(moveFocus ? {} : { focusPane: null }),
      initial: {
        ...(layout ? { layout: toLayout(copyIn(layout)) } : {}),
        ...(size ? { area: size } : {}),
      },
    },
  };
}

/**
 * The state a server renders for these options, for hydrating its HTML (`store.beginHydration`): the same options
 * booted as a server boots them, with storage in memory (nothing this device kept), the address read but never
 * written, no system dark theme, the size given or the server's guess, and the direction given or left to right. Worked out once, when first asked for.
 */
function serverStateOf(env: EnvOptions, own: StoreOptions): () => UiState {
  let state: UiState | undefined;
  return () => {
    if (state) return state;
    const storage = memoryStorage();
    // urlSync's reader, over storage in memory (a layout's sizes kept on this device are the device's); a writer of the
    // host's own has nothing to read. Either way it writes nothing: the address is the instance's.
    const reader = own.sync ? env.features?.find((f) => f.address)?.address?.(storage) : undefined;
    const quiet = { write() {}, flush() {}, cancel() {}, drop() {} };
    const server = createJaliStore(env, {
      ...own,
      initial: { area: SERVER_AREA, ...own.initial },
      storage,
      url: undefined,
      sync: reader ? { ...reader, ...quiet } : undefined,
    });
    boot(server);
    state = { ...server.get(), systemDark: false, dir: env.dir ?? "ltr" };
    server.destroy();
    return state;
  };
}

/**
 * An instance from its kinds and a layout. Its type comes from them: `jali.actions` takes refs of these kinds only,
 * events and the model say which kind, and `jali.page` is there only with a page.
 */
export function createJali<
  const D extends PaneKindBase,
  const L extends PaneKindBase = never,
  const P extends PageBase<any, any> | null | undefined = undefined, // eslint-disable-line @typescript-eslint/no-explicit-any
>(options: JaliOptions<D, L, P>): Jali<RefOf<D | L>, PageOf<P>> {
  try {
    if (process.env.NODE_ENV !== "production")
      warnUnknown(
        "createJali",
        options,
        (key, value) => key === "url" && !!value && typeof value === "object" && "write" in value,
      );
  } catch {
    /* no `process`: production */
  }
  const { env, store: own } = resolveOptions(options);
  const store = createJaliStore(env, own);
  boot(store);
  // Lazy: worked out only if a server's HTML hydrates (`<JaliRoot>` asks then).
  store.serverState = serverStateOf(env, own);
  return store.jali as unknown as Jali<RefOf<D | L>, PageOf<P>>;
}
