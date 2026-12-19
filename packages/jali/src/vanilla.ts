import {
  keepPaneFocus,
  paneDomId,
  storeOf,
  watchMeasure,
  type AnyJali,
  type PaneOf,
} from "@jali/core/adapter";

/** Default accessible label (`aria-label`) for a `<jali-workspace>` pane toolbar. */
const DEFAULT_TOOLBAR_LABEL = "Workspace panes";

/** A custom element host that mounts a Jali workspace and its pane toolbar. */
export interface JaliWorkspaceElement extends HTMLElement {
  /** The Jali workspace instance rendered by this element. Setting it mounts or remounts when connected; setting `null` tears down. */
  jali: AnyJali | null;
  /** Renders the content element for each pane. Setting it mounts or remounts when connected; setting `null` tears down. */
  renderPane: ((pane: PaneOf) => HTMLElement) | null;
  /** Accessible label (`aria-label`) for the pane toolbar. Mirrors the `toolbar-label` attribute (defaults to `"Workspace panes"`). */
  toolbarLabel: string;
}

/** A small DOM renderer. Let the engine handle fitting, activation, history and keyboard commands.
 * Keep the content mounted when a pane folds so text, selection and scroll position survive. */
export function mountWorkspace(
  jali: AnyJali,
  desk: HTMLElement,
  tools: HTMLElement,
  render: (pane: PaneOf) => HTMLElement,
) {
  const store = storeOf(jali);
  const previous = store.dom.port;
  store.dom.use({ ...previous, inPane: (el) => desk.contains(el) });
  store.dom.attach(desk);
  const mounted = new Map<string, { frame: HTMLElement; button: HTMLButtonElement; key: string }>();
  function mount(id: string) {
    const frame = document.createElement("section");
    frame.id = paneDomId(store.dom.id, id);
    frame.tabIndex = -1;
    const activate = () => {
      if (jali.get().view.focused !== id) jali.actions.focus(id);
    };
    frame.addEventListener("focusin", activate);
    frame.onpointerdown = activate;
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-controls", frame.id);
    button.onclick = () => {
      activate();
      frame.focus();
    };
    tools.append(button);
    desk.append(frame);
    const entry = { frame, button, key: "" };
    mounted.set(id, entry);
    return entry;
  }
  const entryFor = (id: string) => mounted.get(id) ?? mount(id);
  function paint(pane: PaneOf) {
    const entry = entryFor(pane.id);
    const { frame, button } = entry;
    const key = JSON.stringify(pane.ref);
    if (key !== entry.key) {
      frame.replaceChildren(render(pane));
      entry.key = key;
    }
    frame.setAttribute("aria-label", pane.title);
    frame.toggleAttribute("data-active", pane.focused);
    frame.hidden = !pane.box;
    if (pane.box) {
      const { x, y, width, height } = pane.box;
      Object.assign(frame.style, {
        left: x + "px",
        top: y + "px",
        width: width + "px",
        height: height + "px",
      });
    }
    button.textContent = pane.title;
    button.tabIndex = pane.focused ? 0 : -1;
    button.setAttribute("aria-pressed", String(pane.focused));
  }
  let focused = jali.get().view.focused;
  function update() {
    const model = jali.model();
    for (const [id, { frame, button }] of mounted)
      if (!model.pane(id)) {
        frame.remove();
        button.remove();
        mounted.delete(id);
      }
    model.panes.forEach(paint);
    model.panes.forEach(({ id }, i) => {
      const button = mounted.get(id)!.button;
      if (tools.children[i] !== button) tools.insertBefore(button, tools.children[i] ?? null);
    });
    const next = jali.get().view.focused;
    if (focused !== next) {
      focused = next;
      keepPaneFocus(store.dom, next);
    }
  }
  tools.onkeydown = (event) => {
    const { key } = event;
    if (key !== "ArrowRight" && key !== "ArrowLeft") return;
    event.preventDefault();
    const list = jali.model().panes;
    if (!list.length) return;
    const index = list.findIndex((p) => p.focused);
    const forward = (key === "ArrowRight") !== (store.get().dir === "rtl");
    const id = list[(index + (forward ? 1 : -1) + list.length) % list.length]!.id;
    jali.actions.focus(id);
    mounted.get(id)?.button.focus();
  };
  const stop = jali.start();
  const unmeasure = watchMeasure(store, desk);
  const off = store.subscribe(update);
  update();
  return () => {
    off();
    unmeasure();
    stop();
    store.dom.attach(null);
    store.dom.use(previous);
    tools.onkeydown = null;
    tools.replaceChildren();
    desk.replaceChildren();
  };
}

/** Build the light-DOM toolbar and desk elements owned by a `<jali-workspace>`. */
function createParts(label: string) {
  const tools = document.createElement("div");
  tools.setAttribute("role", "toolbar");
  tools.className = "jali-vanilla-tools";
  tools.dataset.jaliPart = "tools";
  tools.setAttribute("aria-label", label);
  const desk = document.createElement("div");
  desk.className = "jali-vanilla-desk";
  desk.dataset.jaliPart = "desk";
  return { tools, desk };
}

/** Register `<jali-workspace>` (or a custom tag name) as a Web Component backed by `mountWorkspace`.
 * Idempotent when the tag name is already registered, and a safe no-op outside a browser (returns `undefined` during SSR). */
export function defineWorkspaceElement(
  tagName = "jali-workspace",
): (new () => JaliWorkspaceElement) | undefined {
  if (typeof HTMLElement === "undefined" || typeof customElements === "undefined") return undefined;
  const existing = customElements.get(tagName);
  if (existing) return existing as unknown as new () => JaliWorkspaceElement;

  class WorkspaceElement extends HTMLElement implements JaliWorkspaceElement {
    static readonly observedAttributes = ["toolbar-label"] as const;

    private _jali: AnyJali | null = null;
    private _renderPane: ((pane: PaneOf) => HTMLElement) | null = null;
    private _tools: HTMLDivElement | null = null;
    private _desk: HTMLDivElement | null = null;
    private _dispose: (() => void) | null = null;
    private _connected = false;

    get jali(): AnyJali | null {
      return this._jali;
    }

    set jali(value: AnyJali | null) {
      const next = value ?? null;
      if (this._jali === next) return;
      this._jali = next;
      this.syncMount();
    }

    get renderPane(): ((pane: PaneOf) => HTMLElement) | null {
      return this._renderPane;
    }

    set renderPane(value: ((pane: PaneOf) => HTMLElement) | null) {
      const next = value ?? null;
      if (this._renderPane === next) return;
      this._renderPane = next;
      this.syncMount();
    }

    get toolbarLabel(): string {
      return this.getAttribute("toolbar-label") || DEFAULT_TOOLBAR_LABEL;
    }

    set toolbarLabel(value: string) {
      if (value) this.setAttribute("toolbar-label", value);
      else this.removeAttribute("toolbar-label");
    }

    connectedCallback() {
      this.upgrade("jali");
      this.upgrade("renderPane");
      this.upgrade("toolbarLabel");
      this._connected = true;
      this.ensureParts();
      this.syncMount();
    }

    disconnectedCallback() {
      this._connected = false;
      this.teardown();
      this._tools?.remove();
      this._desk?.remove();
      this._tools = null;
      this._desk = null;
    }

    attributeChangedCallback(name: string) {
      if (name === "toolbar-label") this._tools?.setAttribute("aria-label", this.toolbarLabel);
    }

    private upgrade<K extends "jali" | "renderPane" | "toolbarLabel">(prop: K) {
      if (!Object.prototype.hasOwnProperty.call(this, prop)) return;
      const value = this[prop];
      delete (this as Partial<JaliWorkspaceElement>)[prop];
      this[prop] = value;
    }

    private ensureParts() {
      if (!this._tools || !this._desk) {
        const parts = createParts(this.toolbarLabel);
        this._tools = parts.tools;
        this._desk = parts.desk;
      } else {
        this._tools.setAttribute("aria-label", this.toolbarLabel);
      }
      if (this._tools.parentNode !== this) this.append(this._tools);
      if (this._desk.parentNode !== this) this.append(this._desk);
    }

    private teardown() {
      this._dispose?.();
      this._dispose = null;
    }

    private syncMount() {
      this.teardown();
      if (!this._connected || !this.isConnected || !this._jali || !this._renderPane) return;
      this.ensureParts();
      this._dispose = mountWorkspace(this._jali, this._desk!, this._tools!, this._renderPane);
    }
  }

  customElements.define(tagName, WorkspaceElement);
  return WorkspaceElement;
}
