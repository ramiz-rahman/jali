/**
 * The core finds an adapter's elements through the adapter's `DomPort` (QUALITY-REVIEW P15): it never names
 * @jali/react's classes. These check the core's source for them, that the core asks the port it is given (and does
 * nothing harmful without one), and that @jali/react gives its own.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, row, type JaliOptions } from "@jali/core";
import { flashTab, isDividerDragging, storeOf, tabDropAt, type DomPort } from "@jali/core/adapter";
import { activeTabId, focusShelfChip, shownShelf } from "../../core/src/dom/focus";
import { noDom } from "../../core/src/dom/port";
import { JaliRoot, definePane } from "@jali/react";
import { reactDom } from "../src/dom/port";
import { defaultFeatures, urlSync } from "./features";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <p>Note {params.id}</p>,
});
const make = (options: Partial<JaliOptions> = {}) =>
  createJali({
    ...options,
    panes: [note],
    layout: row(note({ id: 1 }), note({ id: 2 })),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
  });

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(cleanup);

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "test" ? [] : files(p);
    return f.endsWith(".ts") && !f.endsWith(".test.ts") ? [p] : [];
  });

describe("the core's source", () => {
  const root = join(import.meta.dirname, "../../core/src");
  // What the core may still name: what the host writes on its own elements (documented in the guides), and the parts
  // contract's reserved names (actions/content.ts), which it never queries.
  const HOST = new Set([
    "data-jali-chrome",
    "data-pane-region",
    "data-pane-keys",
    "data-no-drag",
    "data-drag-ok",
    "data-autofocus",
  ]);

  it("names no class of @jali/react's, and queries no attribute but the host's", () => {
    const found: string[] = [];
    for (const file of files(root)) {
      const name = relative(root, file);
      if (name === "state/messages.ts" || name === "page/messages.ts") continue;
      const code = readFileSync(file, "utf8")
        // comments say what the adapter renders; only code counts
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      // A name followed by "/" is a module path in a message ("jali-layout/url"), not a class.
      for (const m of code.matchAll(/["'`.\s(]\.?(jali-[a-z-]+)(?![a-z-]|\/)/g))
        if (
          !m[1]!.startsWith("jali-gap") &&
          !m[1]!.startsWith("jali-inset") &&
          !m[1]!.startsWith("jali-switcher-h")
        )
          found.push(`${name}: ${m[1]}`);
      for (const m of code.matchAll(/(?:closest|querySelector(?:All)?)\([^)]*?\[(data-[a-z-]+)/g))
        if (!HOST.has(m[1]!)) found.push(`${name}: [${m[1]}]`);
      for (const m of code.matchAll(/classList\.(add|remove|toggle|contains)/g))
        found.push(`${name}: classList.${m[1]}`);
    }
    expect(found).toEqual([]);
  });
});

describe("a workspace's DomPort", () => {
  it("is noDom until an adapter gives one, and every lookup then finds nothing", () => {
    const store = storeOf(make());
    expect(store.dom.port).toBe(noDom);
    expect(shownShelf(store.dom)).toBeNull();
    expect(focusShelfChip(store.dom)).toBe(false);
    expect(activeTabId(store.dom)).toBeUndefined();
    expect(tabDropAt(store, store.model().panes[0]!.id, 0, 0)).toBeUndefined();
  });

  it("is asked for what the core needs, and told what it does", () => {
    const store = storeOf(make());
    const chip = document.createElement("button");
    const shelf = document.createElement("div");
    shelf.append(chip);
    const tab = document.createElement("div");
    const port: DomPort = {
      ...noDom,
      shelf: vi.fn(() => shelf),
      shelfChip: vi.fn(() => chip),
      tab: vi.fn(() => tab),
      tabOf: vi.fn(() => "note-2"),
      flash: vi.fn(),
      dragging: vi.fn(),
    };
    store.dom.use(port);
    expect(store.dom.port).toBe(port);

    expect(focusShelfChip(store.dom)).toBe(true);
    expect(port.shelfChip).toHaveBeenCalledWith(shelf);
    expect(activeTabId(store.dom)).toBe("note-2");

    vi.useFakeTimers();
    flashTab(store.dom, "note-1");
    vi.runAllTimers();
    vi.useRealTimers();
    expect(port.tab).toHaveBeenCalledWith(store.dom.root(), "note-1");
    expect(port.flash).toHaveBeenCalledWith(tab);

    store.dom.setDragging("row");
    expect(isDividerDragging(store.dom)).toBe(true);
    expect(port.dragging).toHaveBeenLastCalledWith("row", undefined, undefined);
    store.dom.setDragging("pane");
    expect(isDividerDragging(store.dom)).toBe(false);
    store.dom.setDragging(null);
    expect(store.dom.dragging()).toBeNull();
    expect(port.dragging).toHaveBeenLastCalledWith(null, undefined, undefined);
  });

  it("is @jali/react's own once the workspace renders, and finds React's elements", () => {
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    const store = storeOf(jali);
    expect(store.dom.port).toBe(reactDom);
    const frame = store.dom.pane(jali.model().panes[0]!.id)!;
    expect(reactDom.panes(container, frame)?.classList.contains("jali-layout")).toBe(true);
    expect(reactDom.inPane(frame.firstElementChild ?? frame)).toBe(true);
    const release = reactDom.hold(frame);
    expect(release).toBeTypeOf("function");
    expect(frame.querySelector("[data-holding]")).not.toBeNull();
    release!();
    expect(frame.querySelector("[data-holding]")).toBeNull();
    reactDom.dragging("column");
    expect(document.body.classList.contains("jali-resizing-column")).toBe(true);
    reactDom.dragging(null);
    expect(document.body.className).not.toMatch(/jali-/);
  });

  it("holds holdWhileResizing panes across window resizes and releases once resizing settles", () => {
    const heavy = definePane("heavy", {
      title: () => "Heavy",
      holdWhileResizing: true,
      Component: () => <p>Heavy</p>,
    });
    const jali = createJali({
      panes: [heavy, note],
      layout: row(heavy(), note({ id: 1 })),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    let width = 1200;
    const height = 800;
    const prevW = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    const prevH = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => width,
    });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => height,
    });
    vi.useFakeTimers();
    try {
      render(<JaliRoot jali={jali} />);
      const store = storeOf(jali);
      const [heavyId, noteId] = jali.model().panes.map((p) => p.id);
      const heavyFrame = store.dom.pane(heavyId!)!;
      const noteFrame = store.dom.pane(noteId!)!;
      expect(heavyFrame.querySelector("[data-holding]")).toBeNull();
      expect(noteFrame.querySelector("[data-holding]")).toBeNull();

      width = 1000;
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      expect(heavyFrame.querySelector("[data-holding]")).not.toBeNull();
      expect(noteFrame.querySelector("[data-holding]")).toBeNull();

      // Another resize resets the settle timer so the hold stays active.
      act(() => {
        vi.advanceTimersByTime(80);
      });
      width = 900;
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      act(() => {
        vi.advanceTimersByTime(80);
      });
      expect(heavyFrame.querySelector("[data-holding]")).not.toBeNull();

      // Once resizing settles for 120 ms, the hold releases.
      act(() => {
        vi.advanceTimersByTime(50);
      });
      expect(heavyFrame.querySelector("[data-holding]")).toBeNull();
    } finally {
      vi.useRealTimers();
      if (prevW) Object.defineProperty(HTMLElement.prototype, "clientWidth", prevW);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
      if (prevH) Object.defineProperty(HTMLElement.prototype, "clientHeight", prevH);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight;
    }
  });
});
