/**
 * Keyboard layer. Content first:
 *
 * 1. Some keys are taken before anyone (capture phase): the second step of a chord the person started (⌘K, then
 *    ⌘M); while resize mode is on, the arrows, Enter and Esc; while a pointer drag is in progress (gestures/dnd.ts,
 *    gestures/divider-drag.ts), Esc to cancel it; and in content marked `data-pane-keys="content"`, the keys that
 *    move focus between panes (F6 / ⇧F6 by default).
 * 2. The focused content sees the key next. It claims a key with `event.preventDefault()` (or stops propagation),
 *    and the pane layer then leaves it alone. Single character keys, ⌘Z/Ctrl+Z, Enter, Space and the first Esc
 *    are the content's. Content that wants every key (an editor, a terminal) marks itself `data-pane-keys="content"`
 *    and keeps every key but those focus moves. Step 1 takes them before the content can claim them, so focus is
 *    never trapped (WCAG 2.1.2).
 * 3. The pane layer (bubble phase, on window) acts on what is left: the keymap's bindings, then the Esc ladder
 *    (peek, then full screen, then maximise). ⌘K opens the palette and starts a two-step chord (⌘K ⌘M); the second step keeps Mod
 *    held, so it never types into the palette. A key typed while an input method composes text is the input
 *    method's (its Esc closes the candidates), never the pane layer's.
 *
 * A matched command whose check refuses still takes the key and says why, if the refusal has a reason. Keyboard
 * actions never animate.
 */
import type { JaliStore } from "../state/store";
import { topDialog } from "../state/dialogs";
import { isModifierKey, matchChord, type Chord } from "./format";
import { PALETTE_ID } from "./keymap";
import { commandAvailable, commandById, runDef } from "./registry";
import { STEP, STEP_BIG } from "../present/divider-sizes";

const ARROWS: Record<string, "left" | "right" | "top" | "bottom"> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "top",
  ArrowDown: "bottom",
};

/** Resize mode: arrows resize the nearest divider (Shift for bigger steps); Esc or Enter leaves. */
function resizeMode(store: JaliStore, pane: string, e: KeyboardEvent): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.key === "Escape" || e.key === "Enter") {
    store.actions.leaveResizeMode();
    return true;
  }
  const dir = ARROWS[e.key];
  if (!dir) return false;
  const step = (e.shiftKey ? STEP_BIG : STEP) * (dir === "right" || dir === "bottom" ? 1 : -1);
  store.actions.nudgeDivider(pane, dir === "left" || dir === "right", step);
  return true;
}

/** The Esc ladder after content: the peek, then full screen, then maximise. (Modal states and drags took theirs in step 1.) */
function escape(store: JaliStore): boolean {
  const s = store.get();
  if (s.dnd) return false;
  const sheet = store.env.docks && store.model().docks?.sheet;
  if (sheet) store.jali.docks.close(sheet.id);
  else if (s.view.peek) store.actions.closePeek();
  // Full screen says "Escape to exit", with or without a maximised pane (one pane alone is never maximised).
  else if (s.fullScreen) store.actions.toggleFullScreen();
  else if (s.view.zoomed) store.actions.toggleZoom(s.view.zoomed);
  else return false;
  return true;
}

/** One of the instance's dialogs is open (the palette, settings, the chooser or the discard question): it owns the keys. */
const dialogOpen = (store: JaliStore) => !!topDialog(store.get());

const contentOwnsKeys = (t: EventTarget | null) =>
  !!(t as Element | null)?.closest?.('[data-pane-keys="content"]');

/**
 * A key that moves focus between panes, pressed in content that owns its keys: run before the content sees it.
 * Such content may claim F6 too (a terminal sends it to its program, and stops it), and focus must always be able to
 * leave (WCAG 2.1.2).
 */
function focusOut(store: JaliStore, e: KeyboardEvent): boolean {
  if (!contentOwnsKeys(e.target)) return false;
  const km = store.keymap;
  const id = km.find((c) => matchChord(c, e, km.platform));
  return FOCUS_MOVES.has(id) && run(store, id!);
}

function run(store: JaliStore, id: string): boolean {
  if (id === PALETTE_ID) {
    // Through its steps, refused without the `palette()` feature: a key the host bound never opens a dialog that isn't there.
    store.run(store.get().paletteOpen ? "dialogs.closePalette" : "dialogs.openPalette");
    return true;
  }
  const command = commandById(store, id);
  if (!command) return false;
  const answer = commandAvailable(store, command);
  if (answer.message) store.announce(answer.message);
  if (answer.ok) runDef(store, command);
  return true;
}

export interface KeyHandler {
  /** Step 1: a chord's second step, modal states and the focus moves out of content that owns its keys, before content
   *  (capture phase). Returns whether the key was taken. */
  capture(e: KeyboardEvent): boolean;
  /** Step 3: what content left (bubble phase). Returns whether the key was taken. */
  bubble(e: KeyboardEvent): boolean;
  /** The prefix chord waiting for its second step, if any. */
  pending(): Chord | null;
  /** Stop waiting for a second step: the person clicked, or left the window. */
  cancel(): void;
}

/** How long a prefix chord waits for its second step when it opened no palette. */
const CHORD_MS = 2000;

/** A key typed while an input method composes (CJK text): the input method's, never a shortcut. */
const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;

/** One handler per store: it holds the chord in progress, nothing global. */
export function createKeyHandler(store: JaliStore): KeyHandler {
  let pending: Chord | null = null;
  /** When the wait began, and whether the prefix opened the palette: a wait lasts while that palette stays open, or
   *  for `CHORD_MS` without one. Closed with a click, the palette leaves nothing waiting to take ⌘F minutes later. */
  let since = 0;
  let withPalette = false;
  const wait = (c: Chord | null) => {
    pending = c;
    since = Date.now();
    withPalette = store.get().paletteOpen;
  };
  const waiting = () =>
    pending && (withPalette ? store.get().paletteOpen : Date.now() - since < CHORD_MS)
      ? pending
      : (pending = null);
  const km = () => store.keymap;
  const matches = (e: KeyboardEvent) => (c: Chord) => matchChord(c, e, km().platform);
  /** A key's command runs, and the first step of a chord waits for its second. */
  const runOrWait = (id: string | undefined, m: ReturnType<typeof matches>) => {
    if (id) {
      run(store, id);
      wait(km().isPrefix(m) ?? null);
      return true;
    }
    const prefixOnly = km().isPrefix(m);
    if (!prefixOnly) return false;
    wait(prefixOnly);
    return true;
  };
  /** The palette chord: it opens or closes the palette. Closing the palette with ⌘K ends the chord too. */
  const palette = (m: ReturnType<typeof matches>) => {
    run(store, PALETTE_ID);
    wait(store.get().paletteOpen ? (km().isPrefix(m) ?? null) : null);
    return true;
  };

  return {
    pending: waiting,
    cancel: () => void (pending = null),
    capture(e) {
      if (isModifierKey(e) || composing(e)) return false;
      // The second step of a chord the person started on purpose: it comes before content (the palette the prefix
      // opened has focus). Any other key ends the wait and goes on as usual.
      const prefix = waiting();
      pending = null;
      if (prefix) {
        const id = km().find(matches(e), prefix);
        if (id) {
          if (store.get().paletteOpen) store.run("dialogs.closePalette");
          run(store, id);
          return true;
        }
      }
      if (dialogOpen(store)) return false;
      const s = store.get();
      if (s.resizeMode && resizeMode(store, s.resizeMode, e)) return true;
      return focusOut(store, e);
    },
    bubble(e) {
      if (notShortcut(e)) return false;
      // Content that owns its keys keeps every one that reaches here: the keys that move focus were taken in capture.
      if (contentOwnsKeys(e.target)) return false;
      const m = matches(e);
      const id = km().find(m);
      // The palette chord works everywhere, dialogs included, but the discard question: it is answered first, and the
      // palette would open behind it. Otherwise an open dialog owns the keyboard.
      if (id === PALETTE_ID && !store.get().confirm) return palette(m);
      if (dialogOpen(store)) return false;
      if (plainEscape(e)) return escape(store);
      return runOrWait(id, m);
    },
  };
}

/** The keys that move focus between panes. */
const FOCUS_MOVES: ReadonlySet<string | undefined> = new Set([
  "pane.focus.next",
  "pane.focus.previous",
]);

/** A key that is never a shortcut where it bubbles: a modifier alone, one content took, or an input method's. */
const notShortcut = (e: KeyboardEvent) => isModifierKey(e) || e.defaultPrevented || composing(e);

/** Escape with no modifier. */
const plainEscape = (e: KeyboardEvent) =>
  e.key === "Escape" && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;

export interface KeyboardScope {
  /** Where the listeners go. Default: window. */
  target?: Window;
  /**
   * The instance's root element. Given, this instance takes only keys from inside it, and keys with nothing focused
   * (the page body) while it was the last place focus was: two instances on one page never both act on a key.
   * Omitted, it takes every key on the page (one instance per page). The instance's dialogs (`store.dom.layer()`)
   * count as inside it, so a chord started with ⌘K finishes in the palette. `store.dom.root` fits as it is.
   */
  root?: () => ParentNode | null;
}

/** Whether an event's target is a DOM node (a keydown on `window` is not), in the page's realm or the target window's. */
function isNode(t: EventTarget | null, target: Window): t is Node {
  return (
    !!t &&
    (t instanceof Node || t instanceof ((target as unknown as { Node?: typeof Node }).Node ?? Node))
  );
}

export function installKeyboard(
  store: JaliStore,
  { target = window, root }: KeyboardScope = {},
): () => void {
  const keys = createKeyHandler(store);
  let active = false;
  const mine = (e: KeyboardEvent) => {
    if (!root) return true;
    const el = root(),
      t = e.target as Node | null;
    if (!el) return false;
    if (t && isNode(t, target) && (el.contains(t) || store.dom.layer()?.contains(t))) return true;
    return active && (!t || t === target.document.body || t === target.document.documentElement);
  };
  // A click on something unfocusable inside the instance counts as being there, as focus moving in does.
  const onFocus = (e: Event) => {
    const el = root?.();
    const t = e.target;
    if (el && isNode(t, target)) active = el.contains(t) || !!store.dom.layer()?.contains(t);
  };
  const take = (e: KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const onCapture = (e: KeyboardEvent) => {
    if (mine(e) && keys.capture(e)) take(e);
  };
  const onBubble = (e: KeyboardEvent) => {
    if (mine(e) && keys.bubble(e)) take(e);
  };
  // A click or leaving the window ends a chord's wait: the next key is a new one.
  const cancel = () => keys.cancel();
  target.addEventListener("keydown", onCapture, true);
  target.addEventListener("keydown", onBubble);
  target.addEventListener("pointerdown", cancel, true);
  target.addEventListener("blur", cancel);
  if (root) {
    target.addEventListener("focusin", onFocus, true);
    target.addEventListener("pointerdown", onFocus, true);
  }
  return () => {
    target.removeEventListener("keydown", onCapture, true);
    target.removeEventListener("keydown", onBubble);
    target.removeEventListener("pointerdown", cancel, true);
    target.removeEventListener("blur", cancel);
    target.removeEventListener("focusin", onFocus, true);
    target.removeEventListener("pointerdown", onFocus, true);
  };
}
