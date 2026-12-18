/**
 * The framework-free half of `popOut()`: a pane in a floating window that stays on top. Core keeps what is the same
 * for any adapter (allowing it, the words, closing the window when the instance stops; "Pop out pane" is in core's
 * commands, through the window); the
 * adapter brings the window itself (`jali-layout/pop-out` gives React's), which is the instance's own: one per instance.
 */
import type { NodeId } from "../layout/types";
import { popOutEn } from "../state/feature-messages";
import type { JaliStore } from "../state/store";
import { can as gate } from "../actions";
import { installKeyboard } from "../commands/keyboard";
import { trackInput } from "../dom/input";
import { spacingVars } from "../tokens";
import type { AdapterParts, Feature } from "./feature";

/** How an adapter pops a pane of an instance out, and brings it back. */
export interface PopOutWindow {
  /** Whether this browser can (Document Picture-in-Picture: Chrome and Edge on desktop). */
  can(): boolean;
  /** Pop pane `pane` of `store`'s instance out. Resolves `false` when it can't or the browser refused. */
  open(store: JaliStore, pane: NodeId): Promise<boolean>;
  /** Bring the instance's popped-out pane back, and close its window. Nothing when none is out. */
  close(store: JaliStore): void;
  /** The pane popped out of `store`'s instance, if any. */
  pane(store: JaliStore): NodeId | undefined;
}

export const popOutFeature = (window: PopOutWindow, parts?: AdapterParts): Feature => ({
  id: "popOut",
  words: popOutEn,
  // The window closes when the instance stops: unmounted, destroyed, or another instance in its root's place.
  start: (store) => () => window.close(store),
  services: { popOutWindow: window },
  ...(parts ? { parts } : {}),
});

interface DocumentPictureInPicture {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
  window: Window | null;
}

const api = () =>
  (globalThis as { documentPictureInPicture?: DocumentPictureInPicture }).documentPictureInPicture;

/** Whether this browser can pop a pane out. */
const can = () => typeof window !== "undefined" && !!api() && window.isSecureContext;

/** The window an adapter gives `popOutFeature`: `PopOutWindow`, and what the chrome reads to draw a popped-out
 *  pane. */
export interface FloatingWindow extends PopOutWindow {
  /** Told whenever a pane pops out or comes back. */
  subscribe(fn: () => void): () => void;
  /** Where pane `pane`'s content renders while popped out of an instance that renders it in its frame (hydrated);
   *  null otherwise. */
  target(store: JaliStore, pane: NodeId): HTMLElement | null;
}

/** The adapter's markup for the window: its root (made in the window's document), the element a pane's content
 *  renders into in its `frame` (moved into the window and back), and where in `frame` it goes back to. */
export interface PopOutMarkup {
  root(doc: Document): HTMLElement;
  content(frame: HTMLElement): HTMLElement | null;
  home(frame: HTMLElement): HTMLElement | null;
}

interface Session {
  pane: NodeId;
  win: Window;
  /** The window's root (`[data-jali]`). */
  root: HTMLElement;
  /** The pane's content element, moved into the window; null when the content renders there instead (hydrated). */
  moved: HTMLElement | null;
  off: () => void;
}

/** An instance's place in this feature: started (a request that resolves after its instance stopped is dropped),
 *  its latest request (a newer one, or the instance stopping, makes an older one stale), and its window, if one is
 *  open. */
interface Slot {
  on: boolean;
  asked: number;
  s?: Session | undefined;
}

/** Every style the page has, into the floating window's document, so the pane looks the same there: each sheet's
 *  rules, or a link to it when it is cross-origin. */
function copyStyles(from: Document, to: Document) {
  for (const sheet of from.styleSheets) {
    let el: HTMLStyleElement | HTMLLinkElement;
    try {
      el = to.createElement("style");
      el.textContent = Array.from(sheet.cssRules, (r) => r.cssText).join("\n");
    } catch {
      if (!sheet.href) continue;
      el = Object.assign(to.createElement("link"), { rel: "stylesheet", href: sheet.href });
    }
    el.media = sheet.media.mediaText;
    to.head.append(el);
  }
}

/** The page's <html> attributes the window copies: a host's theme class, its direction, language and data-*. */
const copied = (name: string) => /^(class|dir|lang|data-.*)$/.test(name);

/** Each write only when it changes something: the window's look is kept in step on every change of the instance (a
 *  drag's every frame), and a write the window doesn't need still recalculates its styles. */
const put = (on: Element, name: string, value: string | null | undefined) => {
  if (value == null) on.removeAttribute(name);
  else if (on.getAttribute(name) !== value) on.setAttribute(name, value);
};

/** The window's <html> takes the page's copied attributes, and drops the ones the page no longer has. */
function syncHtml(html: HTMLElement, page: HTMLElement) {
  for (const a of Array.from(html.attributes))
    if (a.name !== "style" && !(copied(a.name) && page.hasAttribute(a.name)))
      html.removeAttribute(a.name);
  for (const a of page.attributes) if (copied(a.name)) put(html, a.name, a.value);
}

/** The instance root's spacing and --jali-* tokens. */
function tokensOf(store: JaliStore, el: HTMLElement) {
  const vars: Record<string, string> = { ...spacingVars(store.env.spacing) };
  for (const k of el.style ?? [])
    if (k.startsWith("--jali-")) vars[k] = el.style.getPropertyValue(k);
  return vars;
}

/** The page's zoom, which the browser's ⌘+ doesn't carry over to the window. */
function syncZoom(html: HTMLElement, win: Window) {
  const ratio = window.devicePixelRatio / (win.devicePixelRatio || 1);
  const zoom = Math.abs(ratio - 1) < 0.01 ? "" : String(ratio);
  if (html.style.zoom !== zoom) html.style.zoom = zoom;
}

/** Whether `pane` is the instance's: a pane in the layout tree, or one of its docks, open or not. Popping out a closed
 *  dock opens it once the browser gives the window, and closing a popped-out dock closes the window itself. */
const hasPane = (store: JaliStore, pane: NodeId) =>
  !!store.model().pane(pane) || !!store.env.docks?.pane(pane);

/** Whether pane `pane` may pop out now: the browser can, the pane is there, and the instance allows it (else it says
 *  why). */
function allowed(store: JaliStore, pane: NodeId) {
  if (!can() || !hasPane(store, pane)) return false;
  const answer = gate(store, "popOut", pane);
  if (!answer.ok && answer.message) store.announce(answer.message);
  return answer.ok;
}

/**
 * The window an adapter's `popOut()` gives the instance (`jali-layout/pop-out`): a pane's content in a floating window that stays on top of every other window, as a video call's does,
 * through Document Picture-in-Picture (Chrome and Edge on desktop, 116 and later).
 *
 * The window is the instance's own: one per instance, kept by this feature's window (no module state), closed when
 * the instance stops (its `<JaliRoot>` unmounts, `destroy()`, another instance takes the root). The pane keeps its
 * place, showing "Popped out into its own window" with Bring back.
 *
 * - **State survives:** each pane's content renders once into an element of its own (an adapter's, React's pane/content.tsx); popping out
 *   moves that element into the window, and bringing back moves it home. A portal's target never changes, so the
 *   component, its own `useState`, its subscriptions and its DOM stay. (An instance that hydrated a server's HTML keeps
 *   content in its frames: there the content renders again in the window.) Iframes and media reload when moved.
 * - **Keys:** Jali's keys work in the window: its keyboard is installed there too, and every key pressed in the window
 *   counts as this instance's, whatever `keyboard.scope`.
 * - **Looks:** the window gets the page's stylesheets, and keeps the instance's theme, `--jali-*` tokens, direction
 *   and the page's zoom while it is open; its root is the adapter's (`PopOutMarkup`).
 *
 * The browser's rules: Chrome keeps one floating window across all its tabs (another one closes this, and the pane
 * comes back), and on macOS the window doesn't appear over a full-screen app's Space.
 *
 * One window per instance: the slots of the instances this feature value is given to.
 */
export function createPopOutWindow(
  markup: PopOutMarkup,
): FloatingWindow & { started(store: JaliStore): () => void } {
  const slots = new WeakMap<JaliStore, Slot>();
  const slot = (store: JaliStore) => {
    let x = slots.get(store);
    if (!x) slots.set(store, (x = { on: false, asked: 0 }));
    return x;
  };
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((l) => l());

  /** The window is gone (closed by us, its own ×, another floating window): the content comes home now, and its
   *  frame takes it back on its next render too. */
  const end = (store: JaliStore, s: Session) => {
    const x = slot(store);
    if (x.s !== s) return;
    x.s = undefined;
    s.off();
    const frame = store.dom.pane(s.pane);
    if (s.moved && frame) markup.home(frame)?.append(s.moved);
    if (store.get().docks?.byId[s.pane]?.poppedOut)
      store.env.docks?.returnFromPopOut(store, s.pane);
    changed();
  };

  const self = {
    can,
    pane: (store: JaliStore) => slot(store).s?.pane,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    target: (store: JaliStore, pane: NodeId) => {
      const s = slot(store).s;
      return s?.pane === pane && !s.moved ? s.root : null;
    },
    close(store: JaliStore) {
      const s = slot(store).s;
      if (!s) return;
      end(store, s);
      s.win.close();
    },
    started(store: JaliStore) {
      slot(store).on = true;
      return () => {
        const x = slot(store);
        x.on = false;
        // A request still waiting on the browser is stale, even if the instance starts again before it answers.
        x.asked++;
        self.close(store);
      };
    },
    async open(store: JaliStore, pane: NodeId) {
      const pip = api();
      if (!pip || !allowed(store, pane)) return false;
      const x = slot(store);
      const mine = ++x.asked;
      let win: Window;
      try {
        // Asked at once, inside the person's gesture; the browser refuses without one.
        win = await pip.requestWindow({ width: 480, height: 360 });
      } catch {
        return false;
      }
      // Stale: a newer request, the pane gone, or the instance stopped while the browser answered.
      if (x.asked !== mine || !x.on || !hasPane(store, pane)) {
        win.close();
        return false;
      }
      self.close(store);
      x.s = attach(store, pane, win);
      changed();
      return true;
    },
  };

  function attach(store: JaliStore, pane: NodeId, win: Window): Session {
    const doc = win.document;
    const html = doc.documentElement;
    copyStyles(document, doc);
    const root = markup.root(doc);
    doc.body.append(root);

    // The instance's look, kept in step while the window is open: <html>'s attributes (a host's theme class), the
    // root's theme, tokens and direction, its title, and the page's zoom (the browser's ⌘+ doesn't carry over).
    const page = document.documentElement;
    let tokens = "";
    const sync = () => {
      syncHtml(html, page);
      // The root's data-theme is Jali's resolved theme (or the app's own), and none with `pageTheme: false`.
      const el = store.dom.root() as HTMLElement;
      put(root, "data-theme", el.getAttribute?.("data-theme") || null);
      put(root, "dir", store.env.dir ?? store.get().dir);
      const vars = tokensOf(store, el);
      const next = JSON.stringify(vars);
      if (next !== tokens) {
        tokens = next;
        root.style.cssText = "";
        for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
      }
      const title = store.model().title(pane);
      if (doc.title !== title) doc.title = title;
      syncZoom(html, win);
    };
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(page, { attributes: true });
    const rootEl = store.dom.root();
    if (rootEl instanceof Element)
      watch.observe(rootEl, { attributes: true, attributeFilter: ["style", "data-theme", "dir"] });
    let media: MediaQueryList | undefined;
    const onZoom = () => {
      sync();
      media?.removeEventListener("change", onZoom);
      media = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      media.addEventListener("change", onZoom);
    };
    onZoom();
    win.addEventListener("resize", sync);

    // The content: its own element moved here, so it keeps its state (pane/content.tsx marks it); else rendered here
    // (`target`), in an instance that hydrated a server's HTML.
    const frame = store.dom.pane(pane);
    const moved = frame ? markup.content(frame) : null;
    if (moved) root.append(moved);

    // Jali's keys, and a person's input, in the window too: every key pressed there is this instance's.
    const offKeys = installKeyboard(store, { target: win, root: () => html });
    const offInput = trackInput(doc);
    // The window is one of the instance's surfaces: what is in it is the instance's, and features that listen on each
    // surface's window (pressed()) listen there too.
    const offSurface = store.dom.addSurface(root);
    // The pane leaving the instance closes its window; its title, theme and settings follow.
    const offStore = store.subscribe(() => (hasPane(store, pane) ? sync() : self.close(store)));
    const s: Session = {
      pane,
      win,
      root,
      moved,
      off: () => {
        offSurface();
        offStore();
        offKeys();
        offInput();
        watch.disconnect();
        media?.removeEventListener("change", onZoom);
        win.removeEventListener("resize", sync);
      },
    };
    // The window's own close (its ×, another floating window, the page leaving) brings the pane back.
    win.addEventListener("pagehide", () => end(store, s));
    return s;
  }

  return self;
}
