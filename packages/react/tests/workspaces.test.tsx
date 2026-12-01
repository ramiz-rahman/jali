/// <reference types="vite/client" />
/**
 * More than one workspace on a page, and start-up (docs/reviews/FINDINGS-FROM-DOCS.md 1, 2, 3, 9–12, 18, 25, 27, 28):
 * each store's keys, dialogs, storage, theme and tokens stay its own, and mounting never takes the page's focus.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { act, cleanup, render } from "@testing-library/react";
import shelfCss from "../src/styles/shelf.css?raw";
import chromeCss from "../src/styles/chrome.css?raw";
import * as core from "@jali/core/adapter";
import { memoryLocation, type JaliStore } from "@jali/core/adapter";
import { createUrlSync } from "../../core/src/url/sync";
import { installKeyboard } from "../../core/src/commands/keyboard";
import { startUi } from "../../core/src/boot";
import { createJali, row } from "@jali/core";
import { JaliRoot, definePane } from "@jali/react";
import { parseKeys } from "../../core/src/commands/format";
import { createTestStore } from "../../core/tests/fixtures/workspace";
import { noUrl } from "./features";

const area = { width: 1600, height: 900 };
// With React's dialogs (the fixture's own features have no parts to draw them).
const make = (
  options: Parameters<typeof createTestStore>[0] = {},
  env: Parameters<typeof createTestStore>[1] = {},
) => {
  const s = createTestStore(
    { focusPane: null, ...options, initial: { area, ...options.initial } },
    { features: noUrl(), ...env },
  );
  s.actions.preset("order-chain");
  return s;
};

function keydown(target: EventTarget, init: KeyboardEventInit & { code?: string }) {
  const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
}
const chordAt = (store: JaliStore, target: () => EventTarget, text: string) => {
  const mod = store.keymap.platform === "mac" ? { metaKey: true } : { ctrlKey: true };
  for (const c of parseKeys(text)) {
    const code = /^(Key|Digit)|^Backslash$|^Bracket/.test(c.key) ? c.key : undefined;
    const key = code
      ? code === "Backslash"
        ? "\\"
        : code.replace(/^(Key|Digit)/, "").toLowerCase()
      : c.key;
    act(() => {
      keydown(target(), {
        key,
        ...(code && { code }),
        shiftKey: !!c.shift,
        altKey: !!c.alt,
        ...(c.mod ? mod : {}),
      });
    });
  }
};

class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", (globalThis as { ResizeObserver?: unknown }).ResizeObserver ?? RO);

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("style");
});

describe("keys scoped to a root (1, 12)", () => {
  it("a ⌘K chord finishes in the palette, which renders outside the root", () => {
    // keyboard: { scope: "local" } scopes each workspace's keys to its root while <JaliRoot> has it started.
    const a = make({ id: "a", keyboard: { scope: "local" } }),
      b = make({ id: "b", keyboard: { scope: "local" } });
    const r = render(
      <>
        <JaliRoot jali={a.jali}>
          <button>in a</button>
        </JaliRoot>
        <JaliRoot jali={b.jali}>
          <button>in b</button>
        </JaliRoot>
      </>,
    );
    {
      const inA = r.getByText("in a");
      inA.focus();
      const focused = a.get().view.focused!;
      chordAt(a, () => document.activeElement ?? inA, "Mod+K Mod+M");
      expect(a.get().view.zoomed).toBe(focused);
      expect(a.get().paletteOpen).toBe(false);
      expect(b.get().view.zoomed).toBeFalsy();
      expect(b.get().paletteOpen).toBe(false);
    }
  });
});

describe("dialog ids (2)", () => {
  it("two workspaces' dialogs never share an element id", () => {
    const a = make({ id: "a" }),
      b = make({ id: "b" });
    // No panes: only the dialogs are under test (the fixture's kinds have no components).
    render(
      <>
        <JaliRoot jali={a.jali}>
          <div />
        </JaliRoot>
        <JaliRoot jali={b.jali}>
          <div />
        </JaliRoot>
      </>,
    );
    for (const s of [a, b]) act(() => s.set({ settingsOpen: true }));
    for (const s of [a, b])
      act(() => s.set({ confirm: { panes: [s.get().view.focused!] } as never }));
    let ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of [a, b])
      act(() => s.set({ settingsOpen: false, confirm: null, paletteOpen: true }));
    ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    expect(ids.filter((i) => i.includes("palette")).length).toBe(2);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("default storage (3)", () => {
  it("two stores with their own ids save under their own prefixes", () => {
    const a = core.createJaliStore(
      { kinds: make().env.kinds },
      { initial: { layout: make().get().layout }, id: "orders", focusPane: null },
    );
    const b = core.createJaliStore(
      { kinds: make().env.kinds },
      { initial: { layout: make().get().layout }, id: "notes", focusPane: null },
    );
    a.storage.set("k", "A");
    b.storage.set("k", "B");
    expect(a.storage.get("k")).toBe("A");
    expect(b.storage.get("k")).toBe("B");
  });
  it("createJali saves under its id when no storage is given", () => {
    const note = definePane("note", { title: "Note", Component: () => null });
    const s = createJali({
      panes: [note],
      layout: note(),
      id: "orders",
      features: noUrl(),
      size: area,
      moveFocus: false,
    });
    core.storeOf(s).storage.set("k", "v");
    expect(localStorage.getItem("orders:k")).toBe("v");
  });
  it("the default store keeps its old prefix", () => {
    const s = core.createJaliStore(
      { kinds: make().env.kinds },
      { initial: { layout: make().get().layout }, focusPane: null },
    );
    s.storage.set("k", "v");
    expect(localStorage.getItem("jali:k")).toBe("v");
  });
  it("two URL syncs with their own prefixes keep their own broken link", () => {
    const loc = memoryLocation("");
    createUrlSync({ location: loc }).keepBroken("one");
    createUrlSync({ location: loc, prefix: "n." }).keepBroken("two");
    expect(localStorage.getItem("jali:broken-layout")).toBe("one");
    expect(localStorage.getItem("jali:n.broken-layout")).toBe("two");
  });
});

describe("startUi for one of several workspaces (9, 10, 11): StartOptions { keys, pageTheme }", () => {
  it("pageTheme: false leaves <html> alone", () => {
    const s = make();
    const off = startUi(s, { pageTheme: false });
    act(() => s.set({ settings: { ...s.get().settings, theme: "dark" } }));
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    off();
  });
  it("by default it still writes the theme", () => {
    const s = make();
    const off = startUi(s);
    act(() => s.set({ settings: { ...s.get().settings, theme: "dark" } }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    off();
  });
  it("<JaliRoot> writes the theme on its root and layer too, as on <html>, and follows the setting", () => {
    const s = make();
    const { container } = render(<JaliRoot jali={s.jali} />);
    const root = container.querySelector("[data-jali]")!;
    const layer = document.querySelector("[data-jali-layer]")!;
    act(() => s.set({ settings: { ...s.get().settings, theme: "dark" } }));
    for (const el of [document.documentElement, root, layer])
      expect(el.getAttribute("data-theme")).toBe("dark");
    act(() => s.set({ settings: { ...s.get().settings, theme: "light" } }));
    for (const el of [document.documentElement, root, layer])
      expect(el.getAttribute("data-theme")).toBe("light");
  });
  it("with pageTheme: false, or a data-theme the app gave the root, it writes none of its own (the app's reaches the dialogs)", () => {
    const s = make({}, { pageTheme: false });
    const { container, unmount } = render(<JaliRoot jali={s.jali} />);
    act(() => s.set({ settings: { ...s.get().settings, theme: "dark" } }));
    expect(container.querySelector("[data-jali]")!.hasAttribute("data-theme")).toBe(false);
    expect(document.querySelector("[data-jali-layer]")!.hasAttribute("data-theme")).toBe(false);
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    unmount();
    const t = make();
    const r = render(<JaliRoot jali={t.jali} data-theme="light" />);
    act(() => t.set({ settings: { ...t.get().settings, theme: "dark" } }));
    expect(r.container.querySelector("[data-jali]")!.getAttribute("data-theme")).toBe("light");
    // The app's own, carried to the dialogs (react-codex REACT-15), not Jali's resolved dark.
    expect(document.querySelector("[data-jali-layer]")!.getAttribute("data-theme")).toBe("light");
  });
  it("root scopes its keys, and settings still save", () => {
    const a = make({ id: "a" }),
      b = make({ id: "b" });
    const rootA = document.createElement("div"),
      rootB = document.createElement("div");
    const inA = document.createElement("button"),
      inB = document.createElement("button");
    rootA.append(inA);
    rootB.append(inB);
    document.body.append(rootA, rootB);
    const offA = startUi(a, { keys: { root: () => rootA }, pageTheme: false });
    const offB = startUi(b, { keys: { root: () => rootB }, pageTheme: false });
    try {
      const fa = a.get().view.focused,
        fb = b.get().view.focused;
      keydown(inB, { key: "F6" });
      expect(a.get().view.focused).toBe(fa);
      expect(b.get().view.focused).not.toBe(fb);
      a.set({ settings: { ...a.get().settings, paneCap: 5 } });
      expect(JSON.parse(a.storage.get("settings") ?? "{}").paneCap).toBe(5);
    } finally {
      offA();
      offB();
      rootA.remove();
      rootB.remove();
    }
  });
  it("writes no unprefixed or app variables on <html>", () => {
    const s = make();
    const off = startUi(s);
    const style = document.documentElement.getAttribute("style") ?? "";
    for (const v of ["--gap", "--topbar-h", "--status-h", "--switcher-h"])
      expect(style).not.toMatch(new RegExp(`(^|[ ;])${v}:`));
    off();
  });
});

describe("host commands (18)", () => {
  it("a host's own command can be bound and runs from its keys", () => {
    const run = vi.fn();
    const s = make(
      { keyboard: { keymap: { "host.hello": "Mod+K Mod+H" } } },
      { commands: [{ id: "host.hello", title: "Say hello", group: "Host", run }] },
    );
    expect(core.commandDefsOf(s).some((c) => c.id === "host.hello")).toBe(true);
    const off = installKeyboard(s);
    chordAt(s, () => document.body, "Mod+K Mod+H");
    expect(run).toHaveBeenCalledTimes(1);
    off();
  });
});

describe("mounting (25)", () => {
  it("a workspace mounting leaves page focus where it was", async () => {
    const note = definePane("note", {
      params: { id: Number },
      title: ({ id }) => `Note ${id}`,
      Component: ({ params }) => <button>note {params.id}</button>,
    });
    const s = createJali({
      panes: [note],
      layout: row(note({ id: 1 }), note({ id: 2 })),
      features: noUrl(),
      size: area,
    });
    document.body.focus();
    render(<JaliRoot jali={s} />);
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(document.activeElement).toBe(document.body);
  });
});

describe("tokens and the shelf (27, 28)", () => {
  it("the shelf's phone rule needs no host class", () => {
    const css = shelfCss;
    expect(css).not.toMatch(/\.app\b/);
    const chrome = chromeCss;
    expect(chrome).not.toMatch(/var\(--switcher-h\)/);
  });
});
