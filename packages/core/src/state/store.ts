/**
 * The instance: state, one derived model, and apply(). Layout and view come from the layout ops; actions are pure
 * (actions/) and the store only commits them. Effects leave through sinks given at creation (URL, DOM focus) and
 * through `on("toast")`; announcements are state, so nothing said before the live region mounts is lost. The state's
 * shapes are in state/types.ts, how a write lands in state/invariants.ts, the address's history in state/history.ts
 * and one pane at a time in state/one-pane.ts.
 */
import type { Direction, LayoutContext, NodeId, ViewState } from "../layout/types";
import { linkLayout, type PaneErrorInfo, type PaneKinds } from "../pane-kinds";
import { spacingOf } from "../tokens";
import { hasFeature } from "../features/feature";
import { sameHinge } from "../workspace/stack";
import type { Rename } from "../actions/rename";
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
import type { Measurement, UiState, UrlState, UrlWriter } from "./types";
import { contextOf, reduceState } from "./invariants";
import { createHistory } from "./history";
import { createOnePane } from "./one-pane";
import { createInstance, type Jali, type JaliEvent, type JaliEvents } from "./instance";
import { trackInput } from "../dom/input";
import { modelCache, type Model } from "./model";
import type { Settings } from "./settings";
import { pageEngineOf, type PageEngine, type ProfileBase } from "../profile";
import { presetById, startPane, type Env, type Preset } from "../env";
import { browserStorage, type StoragePort } from "../ports";
import { focusPane } from "../dom/focus";
import { createDom, type JaliDom } from "../dom/scope";
export type { JaliDom } from "../dom/scope";
import { copyIn } from "./ingress";
import { paneStateSync, type PaneStateSync } from "./pane-state";
import { createLifetime } from "./lifetime";
import type { UrlSync } from "../url";
import { createEvents } from "./events";
import { developmentChecks, firstLayout, freezeTree, initialState } from "./initial";
import { startUi } from "../boot";
import { createKeymap, PALETTE_ID, type Keymap, type KeyboardOptions } from "../commands/keymap";
import { commandKeys, type Command } from "../commands/registry";
import { resolveMessages, type MessageOverrides, type Messages } from "./messages";

declare const process: { env: { NODE_ENV?: string } };

/** `view` without the peek, which no address holds. */
function withoutPeek(view: ViewState): ViewState {
  if (!view.peek) return view;
  const { peek: _peek, ...rest } = view;
  return rest;
}

/**
 * An instance's options, resolved once (`resolveOptions`, create-jali.ts) into the one shape the store reads. The
 * fields the env holds (kinds, page, presets, the chrome's options) are copied into it as they are; the rest is the
 * store's own. Adapters and tests make a store from one with `createJaliStore`. What each option means is said once,
 * on `JaliOptions`.
 */
export interface JaliConfig {
  /** This instance's pane kinds (createPaneKinds). */
  kinds: PaneKinds;
  /** The curated page (made with `definePage`). Default: none. */
  profile?: ProfileBase | null | undefined;
  /** Layouts to start from, in menu order. Default: none. */
  presets?: readonly Preset[];
  /** The preset the instance opens on, when no link or saved state says otherwise. Default: the first. An instance
   *  without presets passes `initial.layout` instead, or a `profile` alone: it then starts on its page. */
  preset?: string | undefined;
  name?: string | undefined;
  /** The launcher's kind (it must be in `kinds`). Default: none, so no Split. */
  launcher?: string | undefined;
  commands?: readonly Command[];
  /** The features it has (features/feature.ts), one of each id. */
  features?: readonly import("../features/feature").Feature[] | undefined;
  dir?: Direction | undefined;
  /** `"main"` or nothing (resolved: any other value is a region). */
  landmark?: "main" | undefined;
  /** Trimmed, and nothing when empty. */
  label?: string | undefined;
  confirmDiscard?: false | undefined;
  pageTheme?: false | undefined;
  tabMenu?: import("../commands/tab-menu").TabMenu | undefined;
  rename?: Rename | undefined;
  phone?: import("../env").PhoneOptions | undefined;
  noRoom?: import("../actions/open").NoRoom | undefined;
  allow?: import("../actions/allow").Allow | undefined;
  buttons?: import("../pane/buttons").PaneButtons | undefined;
  onPaneError?: ((error: unknown, info: PaneErrorInfo) => void) | undefined;
  gap?: number | undefined;
  keyboard?: KeyboardOptions | undefined;
  /** Where the instance writes its address (usually `createUrlSync()`, which `boot` and `startUi` read from too).
   *  Default: none. */
  url?: UrlWriter | undefined;
  /** Default: localStorage under `id`. */
  storage?: StoragePort | undefined;
  /** Prefix for this instance's DOM ids. Default "jali". */
  id?: string | undefined;
  initial?: Partial<UiState> | undefined;
  /** Moves DOM focus into a pane after the next paint. Default: Jali's (dom/focus.ts); `null` leaves DOM focus alone. */
  focusPane?: (((scope: JaliDom, id: NodeId, life?: AbortSignal) => void) | null) | undefined;
  unstable?: ((op: string, before: string, after: string) => void) | undefined;
  beforeClose?: BeforeClose | undefined;
  settings?: Partial<Settings> | undefined;
  messages?: MessageOverrides | undefined;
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
  /** The host's close guard in use (`deps.beforeClose`). `createJali` sets it once the first layout is in place. */
  guard: BeforeClose | undefined;
  announce(text: string): void;
  writeUrl(mode: HistoryMode): void;
  /** A toast, for whoever listens to `on("toast")`; toasts sent before anyone listens are kept until someone does. */
  toast(t: Toast): void;
  /** Run the step `name` (actions/index.ts) with `args`, and say what happened: the one way every action is made, by
   *  the app (`jali.actions`), an adapter, a key, a command or an agent. */
  run<N extends StepName>(name: N, ...args: StepArgs<N>): ActionResult;
  /** The steps without a group, by name, each through `run`: `store.actions.close(id)`. */
  actions: Actions;
  /** Keys → command ids, resolved once from the defaults and `deps.keymap`. */
  keymap: Keymap;
  /** The pane kinds and profile this store was made with. */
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
  /** The URL writer this store was made with (`deps.url`). */
  url: UrlWriter | undefined;
  /**
   * While true, the instance moves no DOM focus of its own: not into a pane after a change, not into a dialog's
   * field when it opens, not back when the dialog closes. For something that drives the instance while the person
   * watches (a scripted tour, a remote presenter), so their keyboard focus stays where they left it. Keys the person
   * presses still move focus as usual. Default false.
   */
  focusHeld: boolean;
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
}

/** What of the options the env holds as they are: the rest the store resolves or keeps for itself. */
type Shared = Omit<
  JaliConfig,
  | "preset"
  | "url"
  | "storage"
  | "id"
  | "initial"
  | "focusPane"
  | "unstable"
  | "beforeClose"
  | "settings"
  | "messages"
  | "keyboard"
  | "gap"
>;

/** The env as the store holds it: its words resolved. */
type StoreEnv = Env & { messages: Messages };

/** The env holds the options it shares with the store as they were resolved, and what only the store can work out. */
function envOf(
  deps: JaliConfig,
  shared: Shared,
  page: PageEngine | undefined,
  devPaneError: Env["onPaneError"],
): StoreEnv {
  const messages = resolveMessages(
    deps.messages,
    page?.words,
    deps.features?.map((f) => f.words),
  );
  const env: StoreEnv = {
    presets: [],
    commands: [],
    ...shared,
    profile: deps.profile ?? null,
    palette: hasFeature(deps, "palette"),
    messages,
    spacing: spacingOf({ gap: deps.gap }),
  };
  const onPaneError = deps.onPaneError ?? devPaneError;
  if (onPaneError) env.onPaneError = onPaneError;
  if (page) env.page = page;
  return env;
}

/** How the instance moves DOM focus into a pane: the host's way, Jali's own, or none (no document, or `null`). */
const focusMoverOf = (given: JaliConfig["focusPane"]) =>
  given === undefined ? (typeof document === "undefined" ? null : focusPane) : given;

/**
 * The first state: the layout the instance opens on (`firstLayout`), what this device kept, and `initial` over it.
 * `arrive`: it opens on its page, so the page arrives first.
 */
function firstStateOf(
  env: Env,
  deps: JaliConfig,
  ports: { storage: StoragePort; paneStates: PaneStateSync },
  dev: boolean,
) {
  const { initial } = deps;
  const start = presetById(env, deps.preset);
  // A page-only app (a page, no presets or layout) starts on its page.
  const pageOnly = !initial?.layout && !start && !!env.profile;
  const first = firstLayout(env, initial?.layout, start, dev);
  const state = initialState({ env, ...ports, first, start, ...givenOf(deps) });
  return {
    state,
    arrive: (pageOnly || !!first.page) && !initial?.page,
    // On the preset's own layout, the pane it starts in: boot shows and focuses it, unless a link's layout came.
    startsIn: first.preset && startPane(first.preset, first.layout),
  };
}

/** What the options give of the first state, when they give it. */
const givenOf = ({ settings, dir, initial }: JaliConfig) => ({
  ...(settings ? { settings } : {}),
  ...(dir ? { dir } : {}),
  ...(initial ? { initial } : {}),
});

/** The keymap: the app's commands' own keys, under its keymap. Without Jali's palette, its key is the host's, unless
 *  the host binds it on purpose. */
function keymapOf(env: StoreEnv, keyboard: KeyboardOptions): Keymap {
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

export function createJaliStore(deps: JaliConfig): JaliStore {
  const page = pageEngineOf(deps.profile);
  if (deps.profile && !page)
    throw new Error("Jali: make the page with `definePage`, which gives it the code that runs it");
  // Development-only defaults and checks (state/initial.ts); a production build drops them.
  const { dev: DEV, paneError: devPaneError, unstable: devUnstable } = developmentChecks(deps);
  const {
    preset: _preset,
    url,
    storage: storagePort,
    id = "jali",
    initial: _initial,
    focusPane: focusGiven,
    unstable,
    beforeClose,
    settings: _settings,
    messages: _words,
    keyboard = {},
    gap: _gap,
    ...shared
  } = deps;
  const env = envOf(deps, shared, page, devPaneError);
  const { messages } = env;
  const focusOf = focusMoverOf(focusGiven);
  const dom = createDom(id);
  // The id is the prefix: two instances with their own ids never overwrite each other ("jali" stays "jali").
  const storage = storagePort ?? browserStorage(id);
  const paneStates = paneStateSync(storage);
  const first = firstStateOf(env, deps, { storage, paneStates }, DEV);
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
  const measure = url && "measure" in url ? (url as UrlSync).measure : undefined;
  // urlSync writes only what its reader reads back, with these kinds.
  if (url && "readWith" in url) (url as UrlSync).readWith(() => env.kinds.registry());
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
      ctx: ctxOf(s),
      env,
      titles: s.titles,
      ...(s.hinge ? { hinge: s.hinge } : {}),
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
    guard: beforeClose,
    focusHeld: false,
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
    ctx,
    snapshot: () => snapshotOf(state),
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
    start() {
      if (stop || life.ended()) return () => {};
      const offInput = trackInput();
      const off = startUi(store, {
        keys: (keyboard.scope ?? "page") === "page" ? {} : { root: rootElement },
        pageTheme: deps.pageTheme,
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
      return store.guard;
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
      store.focusHeld || life.ended() ? undefined : focusOf?.(dom, id, life.signal),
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
