/**
 * Explicit start-up. `boot` puts the first state in place before the first render (so the first paint is the shared
 * layout); `startUi` installs the page-lifetime listeners: keyboard, Back/Forward, theme, settings persistence.
 */
import { listen as onWindow } from "./dom/listen";
import * as core from "./layout/engine";
import { installKeyboard, type KeyboardScope } from "./commands/keyboard";

import { applyTheme, resolveTheme, saveSettings, watchSystemTheme } from "./state/settings";
import type { JaliStore } from "./state/store";
import { applyTokens } from "./tokens";
import { ownedPaneState, ownedSelection } from "./state/pane-state";
import { agreeOnArrival } from "./actions/follow";

/** Put the first state in place before the first render: the address's layout if it has one, fitted to the window. */
export function boot(store: JaliStore) {
  const own = store.get().layout;
  // A feature's work before the first render: urlSync opens the address's layout.
  for (const f of store.env.features ?? []) f.boot?.(store);
  const panes = () => core.tree.panes(store.get().layout.root);
  store.actions.noteOpen(panes().map((p) => p.ref));
  const s = store.get();
  const ctx = store.ctx();
  // Still on the preset's own layout (no address took its place): the pane it starts in has focus, its tab shown, and
  // the layout is fitted around it, so a phone shows it. Else the first pane.
  const start = s.layout === own && !s.view.focused ? store.startsIn : undefined;
  const view = start ? { ...s.view, focused: start, focusHistory: [start] } : s.view;
  const layout = core.refit(start ? core.reveal(s.layout, start, ctx) : s.layout, view, ctx);
  // Reuse the store's cached model when refit kept the layout unchanged so the first render skips a second resolve().
  const first =
    view.focused ??
    (layout === s.layout && view === s.view
      ? store.model().visible[0]
      : core.firstShown(layout, view, ctx)) ??
    panes()[0]?.id;
  // The lists' selections agree with what their followers show (a link has done it already).
  const selection = agreeOnArrival(store.env, layout, s.selection, s.selectionOf);
  // Saved pane state is only for panes that show the object it was saved for; selections belong to their lists.
  const owned = ownedPaneState(s, store.env.kinds, layout, store.env.docks?.panes());
  const selected = ownedSelection(s, selection, store.env.kinds, layout);
  store.set({
    layout,
    ...owned,
    ...selected,
    ...(!view.focused && first
      ? { view: { ...view, focused: first, focusHistory: [first] } }
      : view !== s.view
        ? { view }
        : {}),
  });
  // What came from storage and the arriving layout shows is in step with storage; the rest stays there, untouched
  // (another tab's panes), and is never written over by this one.
  store.paneStates.adopt(store.get());
  store.writeUrl("replace");
  // From here on, a change that removes or replaces a pane asks the host's beforeClose.
  store.ready();
}

/** Save pane state (and the objects it belongs to) now: what changed since the last save, over what other tabs saved
 *  meanwhile. Nothing is written when nothing changed. */
export function flushPaneState(store: JaliStore) {
  // While hydrating, the state is the server's: what is written is the state as it will be once the device's comes
  // back, so what the device kept stays and what changed meanwhile is saved too.
  store.paneStates.flush(store.settled());
}

/** What `startUi` takes over: keys (all of the page's, or only the instance's), and the page's theme. */
export interface StartOptions {
  /** Keys: omitted, every key on the page; `{ root }`, only keys from inside the instance and its dialogs. With a
   *  root, no tokens are written on `<html>` (the CSS carries them as fallbacks). */
  keys?: KeyboardScope;
  /** Set `data-theme` on `<html>` from the person's setting. Default true; false inside a page with its own theme
   *  (Jali then follows the system, or the host's `.dark` / `[data-theme]` scopes). */
  pageTheme?: boolean | undefined;
}

/**
 * Listeners for the life of the page: keyboard, Back/Forward, theme, saving settings and pane state, the leave-page
 * prompt. Returns a function that removes them (tests, HMR).
 */
export function startUi(
  store: JaliStore,
  { keys = {}, pageTheme = true }: StartOptions = {},
): () => void {
  if (!keys.root && typeof document !== "undefined") applyTokens(undefined, store.env.spacing);
  let prev = store.get();
  // Pane state changes with typing and scrolling: saved once things settle.
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  const saveSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = undefined;
      flushPaneState(store);
    }, 400);
  };
  // The person's theme from the start, even while hydrating (the server's state has neither their setting nor the
  // system's): `<html>` is not part of what hydrates.
  const theme = store.settled();
  if (pageTheme) applyTheme(resolveTheme(theme.settings.theme, theme.systemDark));
  const offStore = store.subscribe(() => {
    const s = store.get();
    if (s.settings !== prev.settings) saveSettings(store.storage, s.settings);
    if (s.paneState !== prev.paneState || s.paneStateOf !== prev.paneStateOf) saveSoon();
    // A curated page's mode and split layout are the person's: saved on this device, opened panes left out.
    const p = store.env.page;
    const engine = store.env.pageEngine;
    const prefs = p && engine?.prefsToSave(s, prev, store.ctx());
    if (p && prefs) engine?.savePrefs(store.storage, p.id, prefs);
    if (pageTheme && (s.settings.theme !== prev.settings.theme || s.systemDark !== prev.systemDark))
      applyTheme(resolveTheme(s.settings.theme, s.systemDark));
    prev = s;
  });
  // Leaving the page with unsaved work: the browser asks first.
  const onUnload = (e: BeforeUnloadEvent) => {
    store.url?.flush?.();
    if (store.env.confirmDiscard !== false && Object.keys(store.get().unsaved).length)
      e.preventDefault();
  };
  const offUnload = onWindow(window, "beforeunload", onUnload);
  // A save still waiting when the page goes away (a reload, a closed tab, a phone switching apps) is made now, so a
  // draft typed just before is kept. `pagehide` is the page leaving; a hidden page may never come back to run a timer.
  // Whether or not a save is waiting: pane state set before this start (a pane's own mount effect runs before the
  // instance's) has no timer, and the flush writes only what changed since the last save, so it costs nothing else.
  const saveNow = () => {
    clearTimeout(saveTimer);
    saveTimer = undefined;
    flushPaneState(store);
  };
  // The address too: its replace waits up to 250 ms, and a reload within that would reopen the old one. Not when the
  // instance is stopped or destroyed: a write then would land on the next route's address.
  const leaving = () => {
    store.url?.flush?.();
    saveNow();
  };
  const onHidden = () => {
    if (document.visibilityState === "hidden") leaving();
  };
  const offHide = onWindow(window, "pagehide", leaving);
  document.addEventListener("visibilitychange", onHidden);
  const offTheme = watchSystemTheme((systemDark) => store.set({ systemDark }));
  const offKeys = installKeyboard(store, keys);
  // Each feature's listeners for the page's lifetime (urlSync: Back and Forward).
  const offFeatures = (store.env.features ?? []).map((f) => f.start?.(store) ?? (() => {}));
  return () => {
    for (const off of offFeatures) off();
    offStore();
    offTheme();
    offKeys();
    // Pane state still waiting to be saved is saved now, not dropped.
    saveNow();
    offHide();
    document.removeEventListener("visibilitychange", onHidden);
    offUnload();
  };
}
