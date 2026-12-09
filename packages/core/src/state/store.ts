/**
 * The instance: state, one derived model, and apply(). Layout and view come from the layout ops; actions are pure
 * (actions/) and the store only commits them. Effects leave through sinks given at creation (URL, DOM focus) and
 * through `on("toast")`; announcements are state, so nothing said before the live region mounts is lost. The state's
 * shapes are in state/types.ts, how a write lands in state/invariants.ts, the address's history in state/history.ts
 * and one pane at a time in state/one-pane.ts.
 */
import type { Layout, LayoutContext, NodeId, ViewState } from "../layout/types";
import { linkLayout } from "../url/link-params";
import { type PaneKinds } from "../kinds/registry";
import { spacingOf } from "../tokens";
import { hasFeature, serviceOf } from "../features/feature";
import { sameHinge } from "../present/stack";
import { bindSteps, stepOf, type Actions, type StepArgs, type StepName } from "../actions";
import { refusalOf } from "../actions/step";
import type { ActionName } from "../actions/public";
import {
  type ActionResult,
  type BeforeClose,
  type Deferred,
  type HistoryMode,
  type LinkState,
  type Outcome,
  UNAVAILABLE,
  refuse,
  type Snapshot,
  type Toast,
} from "./commit/outcome";
import { apply } from "./commit/run";
import type { ApplyIO } from "./commit/proposal";
import type { Measurement, PageMeasure, UiState, UrlState, UrlWriter } from "./types";
import { contextOf, reduceState } from "./invariants";
import { createHistory } from "./history";
import { createOnePane } from "./one-pane";
import { createInstance, type Jali, type JaliEvent, type JaliEvents } from "./instance";
import { trackInput } from "../dom/input";
import { modelCache, type Model } from "./model";
import type { Settings } from "./settings";
import { pageEngineOf, type PageEngine, type PageBase } from "../page/definition";
import { presetById, startPane, type Env, type Preset } from "../env";
import { browserStorage, type StoragePort } from "../ports";
import { focusPane } from "../dom/focus";
import { createDom, type JaliDom } from "../dom/scope";
export type { JaliDom } from "../dom/scope";
import { copyIn } from "./ingress";
import { paneStateSync, type PaneStateSync } from "./pane-state";
import { createLifetime } from "./lifetime";
import type { UrlSync } from "../url/sync";
import { createEvents } from "./events";
import { developmentChecks, firstLayout, freezeTree, initialState } from "./initial";
import { startUi } from "../boot";
import { createKeymap, PALETTE_ID, type Keymap, type KeyboardOptions } from "../commands/keymap";
import { commandKeys } from "../commands/registry";
import { resolveMessages, type MessageOverrides, type Messages } from "./messages";
import { createHydration } from "./hydration";

declare const process: { env: { NODE_ENV?: string } };

/** `view` without the peek, which no address holds. */
function withoutPeek(view: ViewState): ViewState {
  if (!view.peek) return view;
  const { peek: _peek, ...rest } = view;
  return rest;
}

/**
 * What the env (`x.env`, env.ts) takes as given: every field of `Env` the store doesn't work out itself, which it
 * works out from these (its words, its spacing, the page's engine, whether it draws its palette). `createJali`
 * resolves its options into it (`resolveOptions`); adapters and tests make a store from one with `createJaliStore`.
 */
export type EnvOptions = Partial<
  Omit<Env, "kinds" | "messages" | "spacing" | "palette" | "page" | "pageEngine" | "presets">
> & {
  kinds: PaneKinds;
  /** The curated page (made with `definePage`). Default: none. */
  page?: PageBase | null | undefined;
  /** Layouts to start from, in menu order. Default: none. */
  presets?: readonly Preset[] | undefined;
  /** The app's words over Jali's English. */
  messages?: MessageOverrides | undefined;
  /** The gap between panes, in px. */
  gap?: number | undefined;
  /** The space between the workspace's outer edges and its panes, in px. Default: `gap`. */
  inset?: number | undefined;
};

/** What only the store reads of an instance's options. What each means for an app is said on `JaliOptions`. */
export interface StoreOptions {
  /** The preset the instance opens on, when no link or saved state says otherwise. Default: the first. An instance
   *  without presets passes `initial.layout` instead, or a `page` alone: it then starts on it. */
  preset?: string | undefined;
  /** Where the instance writes its address: a writer of the app's own. Default: `sync`, else none. */
  url?: UrlWriter | undefined;
  /** The `urlSync()` feature's address, which also reads links, holds a write while a gesture lasts and measures a
   *  link's length. */
  sync?: UrlSync | undefined;
  /** Default: localStorage under `id`. */
  storage?: StoragePort | undefined;
  /** Prefix for this instance's DOM ids and its storage. Default "jali". */
  id?: string | undefined;
  /** The layout it starts on (when no link or saved state says otherwise), and its room before it is measured. */
  initial?:
    | { layout?: Layout | undefined; area?: { width: number; height: number } | undefined }
    | undefined;
  settings?: Partial<Settings> | undefined;
  keyboard?: KeyboardOptions | undefined;
  /** Moves DOM focus into a pane after the next paint. Default: Jali's (dom/focus.ts); `null` leaves DOM focus alone. */
  focusPane?: (((scope: JaliDom, id: NodeId, life?: AbortSignal) => void) | null) | undefined;
  unstable?: ((op: string, before: string, after: string) => void) | undefined;
  beforeClose?: BeforeClose | undefined;
}

export interface JaliStore {
  get(): UiState;
  /** A raw state write for interaction state (drag, dialogs, area). Area and pane-cap changes refit the layout. */
  set(patch: Partial<UiState>): void;
  /**
   * What the adapter measured of the panes' element: its usable size, reading direction and fold. The first since the
   * instance started is where it starts; from then on, one pane at a time starting or ending (for this or any other
   * change) is said, and ending it puts back the arrangement from just before it began.
   */
  measure(measured: Measurement): void;
  /** What the dock frame measured of the whole page (minus inset) and its chrome, synchronously before paint. */
  measurePage(area: { width: number; height: number }, chrome?: PageMeasure): void;
  subscribe(fn: () => void): () => void;
  model(): Model;
  ctx(): LayoutContext;
  snapshot(): Snapshot;
  /** Commit an outcome (or a step of the snapshot), and say what happened. Events go out once it is done; `action`
   *  is the public action it makes, which the `layout` event names. Made from host code an action calls (its
   *  `beforeClose`), it commits at once, as its own action: the action asking is worked out again afterwards. */
  apply(o: Outcome, action?: ActionName): ActionResult;
  /** The app's events (instance.ts). */
  on<E extends JaliEvent>(event: E, handler: (event: JaliEvents[E]) => void): () => void;
  /** The instance as an app sees it: what `createJali` returns. */
  jali: Jali;
  /** On a preset's own first layout, the pane it starts in (`PresetOptions.focus`): boot focuses and reveals it,
   *  unless the address brought a layout of its own. */
  startsIn: NodeId | undefined;
  /** The first layout is in place (`boot`): from here on, the host's `beforeClose` (`StoreOptions.beforeClose`) is
   *  asked before a change removes or replaces a pane. Putting the first layout in place closes nothing the person
   *  had. */
  ready(): void;
  announce(text: string): void;
  writeUrl(mode: HistoryMode): void;
  /** A toast, for whoever listens to `on("toast")`; toasts sent before anyone listens are kept until someone does. */
  toast(t: Toast): void;
  /** Run the step `name` (actions/index.ts) with `args`, and say what happened: the one way every action is made, by
   *  the app (`jali.actions`), an adapter, a key, a command or an agent. */
  run<N extends StepName>(name: N, ...args: StepArgs<N>): ActionResult;
  /** The steps without a group, by name, each through `run`: `store.actions.close(id)`. */
  actions: Actions;
  /** Keys → command ids, resolved once from the defaults and `keyboard.keymap`. */
  keymap: Keymap;
  /** The pane kinds and page this store was made with. */
  env: Env;
  /** Where this instance lives in the DOM. */
  dom: JaliDom;
  /** Every word this instance shows or says: English with `createJali({ messages })` over it. */
  messages: Messages;
  storage: StoragePort;
  /** Pane state and its storage (state/pane-state.ts): read once at the start; what this instance changed is merged
   *  into what other tabs wrote, and only its own records are ever removed. */
  paneStates: PaneStateSync;
  /** The address to share, from the URL port. */
  href(): string;
  /** The URL writer this store writes its address to (`StoreOptions.url`, else `sync`). */
  url: UrlWriter | undefined;
  /** The `urlSync()` feature's address, when it has one: it reads links, and Back and Forward. */
  sync: UrlSync | undefined;
  /**
   * Hold focus (`true`) and the instance moves no DOM focus of its own: not into a pane after a change, not into a
   * dialog's field when it opens, not back when the dialog closes. For something that drives the instance while the
   * person watches (a scripted tour, a remote presenter), so their keyboard focus stays where they left it. Keys the
   * person presses still move focus as usual. Not held to start with.
   */
  holdFocus(on: boolean): void;
  /** Whether focus is held (`holdFocus`). */
  focusHeld(): boolean;
  /** Start the page-lifetime listeners: keys, Back and Forward, theme and saving. Returns their stop. `<JaliRoot>` calls
   *  it on mount; calling it while started does nothing. */
  start(): () => void;
  /** A gesture started (a pane or divider drag): `cancel` ends it, removing its listeners and putting back what it
   *  previewed. Stopping or destroying the instance cancels it. Returns the release the gesture calls when it ends on
   *  its own. */
  gesture(cancel: () => void): () => void;
  /** Stop for good (`jali.destroy()`): the listeners stop, a gesture in progress is cancelled, pane state waiting to
   *  be saved is saved, deferred steps (a follow waiting for the selection to rest) and an address write still
   *  waiting are dropped, and the kind registry is no longer listened to. Nothing more is told: batches not yet told
   *  are dropped. A question still open (the host's `beforeClose`, or "Discard unsaved changes?") settles as
   *  `"unavailable"`, every later commit is refused as `"unavailable"` and every raw write is dropped, so nothing
   *  lands on the next route. Calling it again does nothing. */
  destroy(): void;
  /** Whether `destroy()` has run: nothing it is asked to do lands any more. */
  ended(): boolean;
  /** The state a server renders for this instance: the same options, with nothing this device kept (storage, the
   *  system's theme, the page's direction). Set by `createJali`; worked out when first asked for. */
  serverState?: () => UiState;
  /** Hydrating a server's HTML: the store holds what the server rendered (`serverState`), so the first render agrees
   *  with it, until `endHydration()`. Only once per instance (state/hydration.ts). */
  beginHydration(): void;
  /** Hydration is done: what this device kept (settings, a page's mode and layout, pane state, the system's theme and
   *  the page's direction) comes back, in one change. A layout changed meanwhile is kept; the rest comes back still. */
  endHydration(): void;
  /** The state as it is once hydration ends: what the device kept, with what changed meanwhile over it. The state
   *  itself when not hydrating. What saving writes and the page's theme reads, so nothing kept is lost meanwhile. */
  settled(): UiState;
}

/** The env: the options it takes as they were given, and what only the store can work out from them. */
function envOf(
  given: EnvOptions,
  pageEngine: PageEngine | undefined,
  devPaneError: Env["onPaneError"],
): Env {
  const {
    messages: words,
    gap,
    inset,
    page,
    presets = [],
    onPaneError = devPaneError,
    ...rest
  } = given;
  const env: Env = {
    presets,
    commands: [],
    ...rest,
    page: page ?? null,
    palette: hasFeature(given, "palette"),
    messages: resolveMessages(
      words,
      pageEngine?.words,
      given.features?.map((f) => f.words),
    ),
    spacing: spacingOf({ gap, inset }),
  };
  if (onPaneError) env.onPaneError = onPaneError;
  if (pageEngine) env.pageEngine = pageEngine;
  const docks = serviceOf(env, "docks");
  if (docks) env.docks = docks;
  return env;
}

/** How the instance moves DOM focus into a pane: the host's way, Jali's own, or none (no document, or `null`). */
const samePageChrome = (a: PageMeasure | undefined, b: PageMeasure | undefined) =>
  a === b ||
  (!!a &&
    !!b &&
    a.width === b.width &&
    a.height === b.height &&
    a.offset.x === b.offset.x &&
    a.offset.y === b.offset.y);

const samePageArea = (
  a: { width: number; height: number } | undefined,
  b: { width: number; height: number },
) => !!a && a.width === b.width && a.height === b.height;

const focusMoverOf = (given: StoreOptions["focusPane"]) =>
  given === undefined ? (typeof document === "undefined" ? null : focusPane) : given;

/**
 * The first state: the layout the instance opens on (`firstLayout`), what this device kept, and `initial` over it.
 * `arrive`: it opens on its page, so the page arrives first.
 */
function firstStateOf(
  env: Env,
  options: StoreOptions,
  ports: { storage: StoragePort; paneStates: PaneStateSync },
  dev: boolean,
) {
  const { initial, settings } = options;
  const start = presetById(env, options.preset);
  // A page-only app (a page, no presets or layout) starts on its page.
  const pageOnly = !initial?.layout && !start && !!env.page;
  const first = firstLayout(env, initial?.layout, start, dev);
  const state = initialState({
    env,
    ...ports,
    first,
    start,
    settings,
    dir: env.dir,
    area: initial?.area,
  });
  return {
    state,
    arrive: pageOnly || !!first.page,
    // On the preset's own layout, the pane it starts in: boot shows and focuses it, unless a link's layout came.
    startsIn: first.preset && startPane(first.preset, first.layout),
  };
}

/** The keymap: the app's commands' own keys, under its keymap. Without Jali's palette, its key is the host's, unless
 *  the host binds it on purpose. */
function keymapOf(env: Env, keyboard: KeyboardOptions): Keymap {
  const ownPalette = !env.palette && !(PALETTE_ID in (keyboard.keymap ?? {}));
  return createKeymap(
    {
      ...commandKeys({ env }),
      ...(ownPalette ? { [PALETTE_ID]: null } : {}),
      ...keyboard.keymap,
    },
    { ...keyboard, words: keyboard.words ?? env.messages.keys },
  );
}

/** A store from the env's options (`given`) and its own (`options`). */
export function createJaliStore(given: EnvOptions, options: StoreOptions = {}): JaliStore {
  const pageEngine = pageEngineOf(given.page);
  if (given.page && !pageEngine)
    throw new Error("Jali: make the page with `definePage`, which gives it the code that runs it");
  // Development-only defaults and checks (state/initial.ts); a production build drops them.
  const checks = developmentChecks(given, options);
  const { dev: DEV, paneError: devPaneError, unstable: devUnstable } = checks;
  const { sync, id = "jali", keyboard = {}, unstable, beforeClose } = options;
  const url = options.url ?? sync;
  const env = envOf(given, pageEngine, devPaneError);
  const { messages } = env;
  const focusOf = focusMoverOf(options.focusPane);
  const dom = createDom(id);
  // The id is the prefix: two instances with their own ids never overwrite each other ("jali" stays "jali").
  const storage = options.storage ?? browserStorage(id);
  const paneStates = paneStateSync(storage);
  const first = firstStateOf(env, options, { storage, paneStates }, DEV);
  let state: UiState = first.state;
  // `DEV` first: a page without `process` never reads it; a production build folds the test to false and drops it.
  if (DEV && process.env.NODE_ENV !== "production") {
    freezeTree(state.layout);
    freezeTree(state.view);
  }
  // Who hears what the instance did, once each commit ends (state/events.ts). One pane at a time is settled as each
  // ends, whatever changed it.
  const events = createEvents(
    () => state,
    () => {
      onePane.settle();
      history.batchEnded();
    },
    env.docks?.emit,
  );
  const batch = events.batch;
  const offKinds = env.kinds.onChange(() =>
    // A kind registered changes titles and sizes.
    batch(() => events.changed()),
  );
  // The instance's lifetime (state/lifetime.ts): `destroy()` ends it, and whatever still waits on it (a host's
  // answer, a deferred step, a drag in progress) ends with it. Gestures hold the address's history (state/history.ts).
  const life = createLifetime(
    () => history.gestureStarted(),
    () => history.gestureEnded(),
  );
  /** Set as `destroy()` starts: no action commits, and what it ends (a gesture, a strip's last scroll) writes no
   *  address. */
  let ending = false;
  const history = createHistory({
    url,
    sync,
    state: () => urlState(),
    inBatch: () => !!events.batchStart(),
    gesturing: () => life.gesturing(),
    ended: () => ending || life.ended(),
  });
  /** The share of a state an address holds, as a link carries it: without params only the app sets (`appOnly`), and
   *  without the peek. */
  const urlStateOf = ({ layout, view, presetId, page }: LinkState): UrlState => ({
    layout: linkLayout(env.kinds.registry(), layout),
    view: withoutPeek(view),
    presetId,
    page,
  });
  /** The state's, read when the writer writes. */
  const urlState = () => urlStateOf(state);
  // A writer of the host's own writes its own text, which no limit of Jali's measures.
  const measure = url === sync ? sync?.measure : undefined;
  // urlSync writes only what its reader reads back, with these kinds. Without a curated page, `page`, `tab` and the
  // rest are the host's own params.
  sync?.readWith(() => env.kinds.registry(), !!env.page);
  const models = modelCache();
  const defer = (d: Deferred) => {
    const run = d.run;
    life.defer(d.key, d.ms, run && (() => store.apply(run)));
  };

  const rootElement = () => {
    const el = dom.root();
    return el instanceof Element ? el : null;
  };
  const ctxOf = (s: UiState): LayoutContext => contextOf(env, s);
  const ctx = () => ctxOf(state);
  const modelOf = (s: UiState) =>
    models({
      layout: s.layout,
      view: s.view,
      area: s.area,
      ...(s.pageArea ? { pageArea: s.pageArea } : {}),
      ctx: ctxOf(s),
      env,
      titles: s.titles,
      ...(s.hinge ? { hinge: s.hinge } : {}),
      ...(env.docks ? { docks: env.docks.resolve(s, env) } : {}),
    });

  /** `prev` with `patch` over it (reduceState). */
  const reduce = (prev: UiState, patch: Partial<UiState>) => reduceState(env, prev, patch);
  /** Put `next` in place: what changed is frozen in development, and subscribers hear it once the batch ends. */
  const put = (next: UiState) => {
    if (next === state) return;
    if (DEV && process.env.NODE_ENV !== "production") {
      if (next.layout !== state.layout) freezeTree(next.layout);
      if (next.view !== state.view) freezeTree(next.view);
      if (next.selection !== state.selection) freezeTree(next.selection);
      if (next.recent !== state.recent) freezeTree(next.recent);
    }
    state = next;
    events.changed();
  };
  /** A raw write. */
  const write = (patch: Partial<UiState>) => {
    const r = reduce(state, patch);
    put(r.state);
    if (r.refit) store.writeUrl("debounce");
  };

  const onePane = createOnePane({
    get: () => state,
    model: modelOf,
    batchStart: () => events.batchStart(),
    write,
    commit: (o) => void commit(o),
    announce: (text) => store.announce(text),
    messages,
  });

  const store: JaliStore = {
    get: () => state,
    // Once destroyed, a raw write lands nowhere either: a handle kept past the instance changes nothing.
    set: (patch) => (life.ended() ? undefined : batch(() => write(patch))),
    jali: undefined as unknown as Jali,
    startsIn: first.startsIn,
    ready: () => void (guarded = true),
    holdFocus: (on) => void (focusHeld = on),
    focusHeld: () => focusHeld,
    on: events.on,
    subscribe: events.subscribe,
    model: () => modelOf(state),
    measure: ({ area, dir, hinge }) => {
      if (life.ended()) return;
      const s = state;
      if (
        s.area.width !== area.width ||
        s.area.height !== area.height ||
        s.dir !== dir ||
        !sameHinge(s.hinge, hinge)
      )
        store.set({ area, dir, hinge });
      onePane.measured();
    },
    measurePage: (pageArea, pageChrome) => {
      if (life.ended()) return;
      if (!samePageArea(state.pageArea, pageArea) || !samePageChrome(state.pageChrome, pageChrome))
        store.set({ pageArea, pageChrome });
    },
    ctx,
    snapshot: () => snapshotOf(state),
    beginHydration() {
      if (life.ended()) return;
      const server = hydration.begin(state);
      // Not told: this runs as the first render starts, and every part reads the server's state from there.
      if (server) state = server;
    },
    endHydration() {
      const patch = hydration.end(state);
      if (patch) store.set(patch);
    },
    settled: () => {
      const patch = hydration.preview(state);
      return patch ? { ...state, ...patch } : state;
    },
    apply: (o, action) => commit(o, action),
    // Two things said in one action ("1 change discarded", then "Order 1 closed") are one announcement: subscribers
    // hear an action once it is done, so the live region reads both.
    announce: (text) => {
      const from = events.batchStart();
      store.set({
        announcement: {
          text:
            from && state.announcement.seq !== from.announcement.seq
              ? `${state.announcement.text}${/[.!?…]$/.test(state.announcement.text) ? "" : "."} ${text}`
              : text,
          seq: state.announcement.seq + 1,
        },
      });
    },
    writeUrl: (mode) => history.asked(mode),
    toast: events.toast,
    run: (name, ...args) => {
      const [step, as] = stepOf(name);
      // What the caller gave is copied here, once: a later edit of a ref or a layout changes nothing, held or not.
      let given: typeof args;
      try {
        // The chooser's items are the app's own objects (its label reads them by identity); the rest is data.
        given = name === "dialogs.choose" ? args : copyIn(args);
      } catch {
        return commit(() => refuse("invalid"), as);
      }
      // Its check and controls, then its run, as one step: a change held for an answer is the action itself, checked
      // and run again when the answer comes.
      return commit((x: Snapshot) => refusalOf(x, step, given) ?? step.run(x, ...given), as);
    },
    actions: undefined as unknown as Actions,
    keymap: keymapOf(env, keyboard),
    env,
    dom,
    messages,
    storage,
    paneStates,
    href: () => url?.href?.() ?? (typeof location === "undefined" ? "" : location.href),
    url,
    sync,
    start() {
      if (stop || life.ended()) return () => {};
      const offInput = trackInput();
      const off = startUi(store, {
        keys: (keyboard.scope ?? "page") === "page" ? {} : { root: rootElement },
        pageTheme: env.pageTheme,
      });
      // Each start's stop is its own: once it has run, or once another start has taken over, calling it again does
      // nothing, so a stale handle never stops (or forgets) a later start's listeners.
      const mine = () => {
        if (stop !== mine) return;
        stop = null;
        onePane.reset();
        // A drag still going has listeners of its own on the window: it ends with the listeners it began under.
        life.cancelGestures();
        off();
        offInput();
        // A replace still waiting (up to 250 ms) would land on the address of whatever the host shows next.
        url?.drop?.();
      };
      stop = mine;
      return mine;
    },
    gesture: (cancel) => life.gesture(cancel),
    ended: () => life.ended(),
    destroy() {
      if (life.ended()) return;
      // From here nothing is told (even from inside a batch or a listener), no action commits and nothing is written
      // to the address: the next route owns it. Only the cleanup below still writes, unheard.
      ending = true;
      events.end();
      // Stopping saves pane state still waiting to be saved; without a start, nothing saves it at all.
      stop?.();
      // A gesture in progress puts back what it previewed while the instance can still be written to.
      life.cancelGestures();
      // A question still open can never be answered now: the action it held is unavailable, so `settled` resolves.
      const asking = state.confirm;
      if (asking) store.set({ confirm: null });
      // Then everything waiting on the lifetime (a host's answer, a deferred step) ends.
      life.end();
      url?.cancel?.();
      offKinds();
      asking?.settle(UNAVAILABLE);
    },
  };
  let stop: (() => void) | null = null;
  /** Whether the host's `beforeClose` is asked yet (`ready`), and whether DOM focus is held (`holdFocus`). */
  let guarded = false,
    focusHeld = false;
  const hydration = createHydration(() => store.serverState);
  /** What a step reads of `s`. The model is built when a step reads it: `apply` takes snapshots to read the kinds or
   *  the words, and resolving a layout nobody reads is work wasted. */
  function snapshotOf(s: UiState): Snapshot {
    let m: Model | undefined;
    return {
      s,
      get m() {
        return (m ??= modelOf(s));
      },
      ctx: ctxOf(s),
      env,
    };
  }
  // A destroyed instance changes nothing more: a late answer, a timer or a caller that kept a handle is refused.
  function commit(o: Outcome, action?: ActionName): ActionResult {
    return ending ? UNAVAILABLE : apply(io, o, action);
  }
  const io: ApplyIO = {
    get: store.get,
    snapshotOf,
    reduce,
    publish: (next, effects) => batch(() => (put(next), effects())),
    committed: events.committed,
    get beforeClose() {
      return guarded ? beforeClose : undefined;
    },
    // As the address would carry it, through the writer's own encoder (`urlSync()`'s): a writer of the host's own
    // writes its own text, which no limit of Jali's measures.
    linkText: measure && ((l: LinkState) => measure(urlStateOf(l))),
    doneWhenGone: (action) => stepOf(action)[0].done === "when-gone",
    signal: life.signal,
    url: store.writeUrl,
    announce: store.announce,
    toast: store.toast,
    focus: (id: NodeId) =>
      focusHeld || life.ended() ? undefined : focusOf?.(dom, id, life.signal),
    discarded: (panes) => paneStates.discard(panes),
    defer,
    unstable: unstable ?? devUnstable,
  };
  // Every step without a group (public or an adapter's), by name: the same `run` the instance's actions call.
  store.actions = bindSteps(store.run, (name) =>
    name.includes(".") ? undefined : name,
  ) as unknown as Actions;
  store.jali = createInstance(store);
  // As an arrival, which writes no history: the address still holds the link boot is about to read, and boot writes
  // the address itself once it has.
  if (first.arrive) store.run("arrivePage", { fromUrl: true });
  return store;
}
