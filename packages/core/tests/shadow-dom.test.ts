/**
 * Shadow DOM support across `@jali/core`: DOM piercing helpers (`dom/shadow.ts`), focus recovery (`keepPaneFocus`),
 * `dom.scope`, keyboard commands (`scope: "page"` and `scope: "local"`), `keyBelongsToContent`, and reading direction
 * (`dir`) inside an open ShadowRoot.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  activeElementOf,
  containsNode,
  elementById,
  elementFromPointOf,
  eventTarget,
  fullscreenElementOf,
  portalTargetOf,
  shadowRootOf,
} from "../src/dom/shadow";
import { createDom } from "../src/dom/scope";
import { activeTabId, keepPaneFocus } from "../src/dom/focus";
import { noDom } from "../src/dom/port";
import { installKeyboard } from "../src/commands/keyboard";
import { keyBelongsToContent } from "../src/commands/content-keys";
import { parseKeys } from "../src/commands/format";
import { directionOf, watchDirection } from "../src/dom/direction";
import { createTestStore } from "./fixtures/workspace";
import type { JaliStore } from "../src/state/store";

let hosts: HTMLElement[] = [];

function createShadowHost() {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const shadow = host.attachShadow({ mode: "open" });
  return { host, shadow };
}

function keydown(target: EventTarget, init: KeyboardEventInit & { code?: string }) {
  const e = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(e);
  return e;
}

const mod = (store: JaliStore) =>
  store.keymap.platform === "mac" ? { metaKey: true } : { ctrlKey: true };

const chord = (store: JaliStore, target: EventTarget, text: string) => {
  let last!: KeyboardEvent;
  for (const c of parseKeys(text)) {
    const code = /^(Key|Digit)|^Backslash$|^Bracket/.test(c.key) ? c.key : undefined;
    const key = code
      ? code === "Backslash"
        ? "\\"
        : code.replace(/^(Key|Digit)/, "").toLowerCase()
      : c.key;
    last = keydown(target, {
      key,
      ...(code && { code }),
      shiftKey: !!c.shift,
      altKey: !!c.alt,
      ...(c.mod ? mod(store) : {}),
    });
  }
  return last;
};

afterEach(() => {
  for (const h of hosts) h.remove();
  hosts = [];
  vi.restoreAllMocks();
});

describe("dom/shadow helpers", () => {
  it("shadowRootOf returns the enclosing open ShadowRoot and null for light DOM or detached elements", () => {
    const { host, shadow } = createShadowHost();
    const inner = document.createElement("div");
    const deep = document.createElement("span");
    inner.append(deep);
    shadow.append(inner);

    expect(shadowRootOf(inner)).toBe(shadow);
    expect(shadowRootOf(deep)).toBe(shadow);
    expect(shadowRootOf(shadow)).toBe(shadow);
    expect(shadowRootOf(host)).toBeNull();
    expect(shadowRootOf(document.body)).toBeNull();
    expect(shadowRootOf(document)).toBeNull();
    expect(shadowRootOf(null)).toBeNull();
    expect(shadowRootOf(undefined)).toBeNull();

    // A detached <a> has a `.host` property (URLUtils) but nodeType === 1, not 11.
    const anchor = document.createElement("a");
    anchor.href = "https://example.com";
    expect(shadowRootOf(anchor)).toBeNull();
  });

  it("activeElementOf pierces single and nested open ShadowRoots", () => {
    const lightBtn = document.createElement("button");
    document.body.append(lightBtn);
    hosts.push(lightBtn);
    lightBtn.focus();
    expect(activeElementOf(document.body)).toBe(lightBtn);

    const { shadow } = createShadowHost();
    const btn = document.createElement("button");
    shadow.append(btn);
    btn.focus();
    expect(activeElementOf(btn)).toBe(btn);
    expect(activeElementOf(document.body)).toBe(btn);

    // Nested open shadow root
    const nestedHost = document.createElement("div");
    shadow.append(nestedHost);
    const nestedShadow = nestedHost.attachShadow({ mode: "open" });
    const nestedBtn = document.createElement("button");
    nestedShadow.append(nestedBtn);
    nestedBtn.focus();
    expect(activeElementOf(nestedBtn)).toBe(nestedBtn);
    expect(activeElementOf(btn)).toBe(nestedBtn);
    expect(activeElementOf(document.body)).toBe(nestedBtn);
  });

  it("fullscreenElementOf reads shadowRoot.fullscreenElement and pierces nested shadows", () => {
    const { host, shadow } = createShadowHost();
    const paneEl = document.createElement("section");
    shadow.append(paneEl);

    Object.defineProperty(shadow, "fullscreenElement", {
      configurable: true,
      get: () => paneEl,
    });
    expect(fullscreenElementOf(paneEl)).toBe(paneEl);

    // Light DOM document.fullscreenElement pointing to host pierces into shadowRoot.fullscreenElement
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => host,
    });
    expect(fullscreenElementOf(document.body)).toBe(paneEl);

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => null,
    });
  });

  it("eventTarget returns the originating inner element even when retargeted at window", () => {
    const { host, shadow } = createShadowHost();
    const innerBtn = document.createElement("button");
    shadow.append(innerBtn);

    let seenRetargeted: EventTarget | null = null;
    let seenOrigin: EventTarget | null = null;
    const onWin = (e: Event) => {
      seenRetargeted = e.target;
      seenOrigin = eventTarget(e);
    };
    window.addEventListener("keydown", onWin);
    try {
      keydown(innerBtn, { key: "F6" });
    } finally {
      window.removeEventListener("keydown", onWin);
    }
    expect(seenRetargeted).toBe(host);
    expect(seenOrigin).toBe(innerBtn);
  });

  it("elementById resolves ids inside the shadow root before falling back to document", () => {
    const { shadow } = createShadowHost();
    const heading = document.createElement("h2");
    heading.id = "shadow-only-id";
    heading.textContent = "Inside Shadow";
    const sibling = document.createElement("div");
    shadow.append(heading, sibling);

    const light = document.createElement("div");
    light.id = "light-only-id";
    document.body.append(light);
    hosts.push(light);

    expect(document.getElementById("shadow-only-id")).toBeNull();
    expect(elementById(sibling, "shadow-only-id")).toBe(heading);
    expect(elementById(sibling, "light-only-id")).toBe(light);
    expect(elementById(sibling, "missing-id")).toBeNull();
  });

  it("elementFromPointOf prefers shadowRoot.elementFromPoint and pierces nested shadows", () => {
    const { host, shadow } = createShadowHost();
    const tab = document.createElement("button");
    shadow.append(tab);

    // Case 1: shadowRoot exposes elementFromPoint directly
    Object.defineProperty(shadow, "elementFromPoint", {
      configurable: true,
      value: vi.fn(() => tab),
    });
    expect(elementFromPointOf(50, 20, tab)).toBe(tab);

    // Case 2: document.elementFromPoint hits host, pierces into shadowRoot.elementFromPoint
    const docHit = vi.fn(() => host);
    const orig = document.elementFromPoint;
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: docHit });
    try {
      expect(elementFromPointOf(50, 20, document.body)).toBe(tab);
    } finally {
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: orig });
    }
  });

  it("containsNode crosses open shadow boundaries upward", () => {
    const { host, shadow } = createShadowHost();
    const outer = document.createElement("div");
    outer.append(host);
    document.body.append(outer);
    hosts.push(outer);

    const container = document.createElement("div");
    const leaf = document.createElement("span");
    container.append(leaf);
    shadow.append(container);

    const unrelated = document.createElement("div");
    document.body.append(unrelated);
    hosts.push(unrelated);

    expect(containsNode(container, leaf)).toBe(true);
    expect(containsNode(shadow, leaf)).toBe(true);
    expect(containsNode(host, leaf)).toBe(true);
    expect(containsNode(outer, leaf)).toBe(true);
    expect(containsNode(container, unrelated)).toBe(false);
    expect(containsNode(unrelated, leaf)).toBe(false);
    expect(containsNode(null, leaf)).toBe(false);
    expect(containsNode(container, null)).toBe(false);
  });

  it("portalTargetOf returns the ShadowRoot inside shadow DOM and document.body in light DOM", () => {
    const { host, shadow } = createShadowHost();
    const root = document.createElement("div");
    shadow.append(root);

    expect(portalTargetOf(root)).toBe(shadow);
    expect(portalTargetOf(shadow)).toBe(shadow);
    expect(portalTargetOf(host)).toBe(document.body);
    expect(portalTargetOf(document.body)).toBe(document.body);
    expect(portalTargetOf(null)).toBe(document.body);
  });
});

describe("dom.scope and keepPaneFocus inside Shadow DOM", () => {
  it("resolves panes, tracks containment across shadow boundaries, and recovers focus cleanly", () => {
    const { shadow } = createShadowHost();
    const dom = createDom("sh");
    const appRoot = document.createElement("div");
    const layer = document.createElement("div");
    const paneA = document.createElement("section");
    paneA.id = "sh-pane-a";
    paneA.tabIndex = -1;
    paneA.dataset.pane = "a";
    const paneB = document.createElement("section");
    paneB.id = "sh-pane-b";
    paneB.tabIndex = -1;
    paneB.dataset.pane = "b";
    const btnInA = document.createElement("button");
    paneA.append(btnInA);
    const chromeBtn = document.createElement("button");
    chromeBtn.setAttribute("data-jali-chrome", "");
    const dialogBtn = document.createElement("button");
    layer.append(dialogBtn);
    const tabB = document.createElement("button");
    tabB.dataset.tab = "b";
    appRoot.append(paneA, paneB, chromeBtn, tabB);
    shadow.append(appRoot, layer);

    dom.attach(appRoot);
    dom.attachLayer(layer);
    dom.use({
      ...noDom,
      inPane: (el) => !!el.closest("[data-pane]"),
      tabOf: (el) => el.closest<HTMLElement>("[data-tab]")?.dataset.tab,
    });

    const outsideBtn = document.createElement("button");
    document.body.append(outsideBtn);
    hosts.push(outsideBtn);

    expect(dom.pane("a")).toBe(paneA);
    expect(dom.pane("b")).toBe(paneB);
    expect(dom.contains(btnInA)).toBe(true);
    expect(dom.contains(dialogBtn)).toBe(true);
    expect(dom.contains(outsideBtn)).toBe(false);

    // activeTabId resolves a focused tab inside the shadow root
    tabB.focus();
    expect(activeTabId(dom)).toBe("b");

    // Moving from pane A to pane B inside the shadow root focuses pane B
    btnInA.focus();
    expect(activeElementOf(appRoot)).toBe(btnInA);
    keepPaneFocus(dom, "b");
    expect(activeElementOf(appRoot)).toBe(paneB);

    // Does not steal focus from the overlay layer inside the shadow root
    dialogBtn.focus();
    keepPaneFocus(dom, "a");
    expect(activeElementOf(appRoot)).toBe(dialogBtn);

    // Does not steal focus from [data-jali-chrome] inside the shadow root
    chromeBtn.focus();
    keepPaneFocus(dom, "a");
    expect(activeElementOf(appRoot)).toBe(chromeBtn);

    // Does not steal focus from a light DOM element outside the shadow root
    outsideBtn.focus();
    keepPaneFocus(dom, "a");
    expect(activeElementOf(appRoot)).toBe(outsideBtn);

    // Recovers from document.body when fromBody is true, leaves it when false
    outsideBtn.blur();
    document.body.focus();
    keepPaneFocus(dom, "a", { fromBody: false });
    expect(activeElementOf(appRoot)).not.toBe(paneA);
    keepPaneFocus(dom, "a", { fromBody: true });
    expect(activeElementOf(appRoot)).toBe(paneA);
  });
});

describe("keyboard commands inside Shadow DOM", () => {
  let store: JaliStore;
  let off: () => void;

  beforeEach(() => {
    store = createTestStore({ initial: { area: { width: 1600, height: 900 } } });
    store.actions.preset("order-chain");
    off = () => {};
  });

  afterEach(() => {
    off();
  });

  it('scope: "page" handles F6, chords, data-pane-keys="content", and keyBelongsToContent across shadow boundary', () => {
    const { shadow } = createShadowHost();
    const content = document.createElement("div");
    content.tabIndex = 0;
    const input = document.createElement("input");
    shadow.append(content, input);

    off = installKeyboard(store);

    // keyBelongsToContent inspects composedPath()[0] even when retargeted at window
    let belongs = false;
    const spy = (e: KeyboardEvent) => {
      belongs = keyBelongsToContent(e);
    };
    window.addEventListener("keydown", spy);
    try {
      keydown(input, { key: "a" });
    } finally {
      window.removeEventListener("keydown", spy);
    }
    expect(belongs).toBe(true);

    // F6 cycles focus across panes
    const before = store.get().view.focused;
    expect(keydown(content, { key: "F6" }).defaultPrevented).toBe(true);
    expect(store.get().view.focused).not.toBe(before);

    // Mod+K Mod+M chord runs from inside the shadow root
    const targetId = store.get().view.focused!;
    chord(store, content, "Mod+K");
    expect(store.get().paletteOpen).toBe(true);
    chord(store, content, "Mod+M");
    expect(store.get().paletteOpen).toBe(false);
    expect(store.get().view.zoomed).toBe(targetId);

    // Escape unzooms
    expect(keydown(content, { key: "Escape" }).defaultPrevented).toBe(true);
    expect(store.get().view.zoomed).toBeUndefined();

    // data-pane-keys="content" keeps Mod+K while F6 still escapes in capture phase
    content.dataset.paneKeys = "content";
    content.addEventListener("keydown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    chord(store, content, "Mod+K");
    expect(store.get().paletteOpen).toBe(false);
    const stuckOn = store.get().view.focused;
    expect(keydown(content, { key: "F6" }).defaultPrevented).toBe(true);
    expect(store.get().view.focused).not.toBe(stuckOn);
  });

  it('scope: "local" isolates keyboard shortcuts to the instance inside its ShadowRoot', () => {
    const { shadow: shadowA } = createShadowHost();
    const { shadow: shadowB } = createShadowHost();

    const storeA = store;
    const storeB = createTestStore({ initial: { area: { width: 1600, height: 900 } } });
    storeB.actions.preset("order-chain");

    const rootA = document.createElement("div");
    const layerA = document.createElement("div");
    const inA = document.createElement("button");
    const inLayerA = document.createElement("input");
    rootA.append(inA);
    layerA.append(inLayerA);
    shadowA.append(rootA, layerA);
    storeA.dom.attach(rootA);
    storeA.dom.attachLayer(layerA);

    const rootB = document.createElement("div");
    const inB = document.createElement("button");
    rootB.append(inB);
    shadowB.append(rootB);
    storeB.dom.attach(rootB);

    const outside = document.createElement("button");
    document.body.append(outside);
    hosts.push(outside);

    const offA = installKeyboard(storeA, { root: () => rootA });
    const offB = installKeyboard(storeB, { root: () => rootB });
    off = () => {
      offA();
      offB();
    };

    const fa = storeA.get().view.focused;
    const fb = storeB.get().view.focused;

    // Outside keydown affects neither shadow instance
    keydown(outside, { key: "F6" });
    expect(storeA.get().view.focused).toBe(fa);
    expect(storeB.get().view.focused).toBe(fb);

    // Keydown inside shadow A only moves A
    keydown(inA, { key: "F6" });
    expect(storeA.get().view.focused).not.toBe(fa);
    expect(storeB.get().view.focused).toBe(fb);

    // Keydown inside shadow B only moves B
    keydown(inB, { key: "F6" });
    expect(storeB.get().view.focused).not.toBe(fb);

    // Mod+K started in rootA can finish its chord from layerA inside the same shadow root
    const zoomedA = storeA.get().view.focused!;
    chord(storeA, inA, "Mod+K");
    expect(storeA.get().paletteOpen).toBe(true);
    chord(storeA, inLayerA, "Mod+M");
    expect(storeA.get().paletteOpen).toBe(false);
    expect(storeA.get().view.zoomed).toBe(zoomedA);
    expect(storeB.get().view.zoomed).toBeUndefined();

    // Pointer press inside shadow A activates A for body-targeted keydowns; clicking outside clears it
    inA.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    const beforeBodyF6 = storeA.get().view.focused;
    storeA.actions.toggleZoom(zoomedA);
    keydown(document.body, { key: "F6" });
    expect(storeA.get().view.focused).not.toBe(beforeBodyF6);

    outside.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    const afterOutside = storeA.get().view.focused;
    keydown(document.body, { key: "F6" });
    expect(storeA.get().view.focused).toBe(afterOutside);
  });
});

describe("direction inside Shadow DOM", () => {
  it("watchDirection observes dir changes inside an open ShadowRoot and on the host", async () => {
    const { host, shadow } = createShadowHost();
    const wrapper = document.createElement("div");
    const root = document.createElement("div");
    wrapper.append(root);
    shadow.append(wrapper);

    const onChange = vi.fn();
    const stop = watchDirection(onChange, root);
    try {
      wrapper.setAttribute("dir", "rtl");
      await Promise.resolve();
      expect(onChange).toHaveBeenCalledTimes(1);

      host.setAttribute("dir", "rtl");
      await Promise.resolve();
      expect(onChange).toHaveBeenCalledTimes(2);
    } finally {
      stop();
    }
  });

  it("directionOf reads computed direction on an element inside Shadow DOM", () => {
    const { shadow } = createShadowHost();
    const root = document.createElement("div");
    root.style.direction = "rtl";
    shadow.append(root);

    expect(directionOf(undefined, root)).toBe("rtl");
    expect(directionOf("ltr", root)).toBe("ltr");
  });
});
