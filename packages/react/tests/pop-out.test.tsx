// @vitest-environment jsdom
/**
 * Pop out as a stable feature (react-opus REACT-11, react-codex REACT-9, core-opus CORE-11, core-codex CORE-11), with
 * a fake Document Picture-in-Picture whose "window" is an iframe's: the window is the workspace's own (one per
 * workspace, no module state), the content moves into it whole and comes back whole (its `useState` survives), Jali's
 * keys work there, a refused request resolves false, and the window closes on unmount, `destroy()` and a store swap.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";
import { defaultFeatures, popOut, urlSync } from "./features";
import { dock, docks } from "../src/docks/feature";

function Counter({ id }: { id: string }) {
  const [n, setN] = useState(0);
  return (
    <button type="button" data-counter={id} onClick={() => setN((x) => x + 1)}>
      {id}:{n}
    </button>
  );
}
const note = definePane("note", {
  params: { n: Number },
  title: ({ n }) => `Note ${n}`,
  Component: ({ node }) => <Counter id={node.id} />,
});
const make = (options: { scope?: "page" | "local" } = {}) =>
  createJali({
    panes: [note],
    layout: row(pane(note({ n: 1 }), { id: "a" }), pane(note({ n: 2 }), { id: "b" })),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() }), popOut()],
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
    keyboard: { platform: "mac", ...(options.scope ? { scope: options.scope } : {}) },
  });

/** A floating window, as the browser's: an iframe's window, closed by taking the iframe out and saying `pagehide`. */
let windows: Window[] = [];
const closed = new WeakSet<Window>();
let refuse = false;
function floating(): Window {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const win = frame.contentWindow!;
  win.close = () => {
    if (closed.has(win)) return;
    closed.add(win);
    win.dispatchEvent(new Event("pagehide"));
    frame.remove();
  };
  windows.push(win);
  return win;
}
const open = () =>
  windows.filter((w) => !closed.has(w) && w.document.querySelector("[data-jali-popout]"));

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});
beforeEach(() => {
  refuse = false;
  vi.stubGlobal("documentPictureInPicture", {
    window: null,
    requestWindow: async () => {
      if (refuse) throw new DOMException("No user activation", "NotAllowedError");
      return floating();
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  for (const w of windows) w.close();
  windows = [];
});
afterAll(() => {
  Reflect.deleteProperty(window, "isSecureContext");
});

const popOutButton = (c: HTMLElement, title: string) =>
  c.querySelector<HTMLButtonElement>(`[aria-label="Pop out ${title}"]`);

describe("Pop out, the workspace's own window", () => {
  it("keeps a pane in place if the browser blocks an ordinary popup", async () => {
    vi.stubGlobal("documentPictureInPicture", undefined);
    const blocked = vi.fn(() => null);
    vi.stubGlobal("open", blocked);
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    await act(async () => void jali.actions.focus("a"));
    await act(async () => void fireEvent.click(popOutButton(container, "Note 1")!));
    expect(blocked).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-counter="a"]')).toBeTruthy();
    expect(container.querySelector(".jali-popped-out")).toBeNull();
  });

  it("moves the content into the window whole, and back: its own state survives both ways", async () => {
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    const counter = () =>
      (open()[0]?.document ?? document).querySelector<HTMLButtonElement>('[data-counter="a"]')!;
    fireEvent.click(counter());
    fireEvent.click(counter());
    expect(counter().textContent).toBe("a:2");
    await act(async () => void jali.actions.focus("a"));
    await act(async () => {
      fireEvent.click(popOutButton(container, "Note 1") ?? container);
      await Promise.resolve();
    });
    // The window has the content (the same element, still at 2), with [data-jali] on its root.
    const [win] = open();
    expect(win).toBeTruthy();
    expect(win!.document.querySelector(".jali-popout")?.hasAttribute("data-jali")).toBe(true);
    expect(counter().ownerDocument).toBe(win!.document);
    expect(counter().textContent).toBe("a:2");
    expect(container.querySelector(".jali-popped-out")?.textContent).toContain(
      "Popped out into its own window",
    );
    fireEvent.click(counter());
    expect(counter().textContent).toBe("a:3");
    // Bring back: the window closes, and the content is home, still at 3.
    act(
      () =>
        void fireEvent.click(
          container.querySelector<HTMLButtonElement>(".jali-popped-out button")!,
        ),
    );
    expect(open()).toHaveLength(0);
    expect(counter().ownerDocument).toBe(document);
    expect(counter().textContent).toBe("a:3");
  });

  it("takes Jali's keys in the window, whatever keyboard.scope says", async () => {
    const jali = make({ scope: "local" });
    const { container } = render(<JaliRoot jali={jali} />);
    await act(async () => {
      jali.actions.focus("a");
      fireEvent.click(popOutButton(container, "Note 1")!);
      await Promise.resolve();
    });
    const doc = open()[0]!.document;
    const target = doc.querySelector("[data-counter]")!;
    // ⌘K ⌘M in the window maximises the focused pane.
    const press = (key: string) =>
      target.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          code: `Key${key.toUpperCase()}`,
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    act(() => {
      press("k");
      press("m");
    });
    expect(jali.get().view.zoomed).toBe("a");
  });

  it("keeps two panes in separate windows and returns only the one closed", async () => {
    vi.stubGlobal("open", floating);
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    // jsdom measures zero. Give both panes visible headers before using their buttons.
    act(() => storeOf(jali).set({ area: { width: 1200, height: 800 } }));
    expect(storeOf(jali).model().visible).toEqual(["a", "b"]);
    await act(async () => {
      fireEvent.click(popOutButton(container, "Note 1")!);
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(popOutButton(container, "Note 2")!);
      await Promise.resolve();
    });
    expect(open()).toHaveLength(2);
    expect(open()[1]!.document.querySelector('[data-counter="b"]')).not.toBeNull();
    act(() => open()[0]!.close());
    expect(open()).toHaveLength(1);
    expect(open()[0]!.document.querySelector('[data-counter="b"]')).not.toBeNull();
    expect(document.querySelector('[data-counter="a"]')).not.toBeNull();
  });

  it("resolves false when the browser refuses the window, and nothing changes", async () => {
    refuse = true;
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    await act(async () => {
      fireEvent.click(popOutButton(container, "Note 1")!);
      await new Promise((r) => setTimeout(r, 0));
    });
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(open()).toHaveLength(0);
    expect(container.querySelector(".jali-popped-out")).toBeNull();
  });

  it.each([
    ["its root unmounts", (r: ReturnType<typeof render>) => r.unmount()],
    ["destroy()", (_r: ReturnType<typeof render>, jali: ReturnType<typeof make>) => jali.destroy()],
    [
      "another workspace takes the root",
      (r: ReturnType<typeof render>) => r.rerender(<JaliRoot jali={make()} />),
    ],
  ])("closes the window when %s", async (_, end) => {
    const jali = make();
    const r = render(<JaliRoot jali={jali} />);
    await act(async () => {
      fireEvent.click(popOutButton(r.container, "Note 1")!);
      await Promise.resolve();
    });
    expect(open()).toHaveLength(1);
    act(() => end(r, jali));
    expect(open()).toHaveLength(0);
  });

  it("touches the window's look only when the look changes, not on every change of the instance (#29)", async () => {
    const jali = make();
    const r = render(<JaliRoot jali={jali} />);
    await act(async () => {
      fireEvent.click(popOutButton(r.container, "Note 1")!);
      await Promise.resolve();
    });
    const win = open()[0]!;
    const watch = new MutationObserver(() => {});
    watch.observe(win.document.documentElement, { attributes: true, subtree: true });
    // A drag in the main window writes the state every frame; focus moving is the same kind of change.
    act(() => void jali.actions.focus("b"));
    act(() => void jali.actions.focus("a"));
    expect(watch.takeRecords()).toEqual([]);
    expect(win.document.title).toBe("Note 1");
    const s = storeOf(jali);
    act(() => s.set({ settings: { ...s.get().settings, theme: "dark" } }));
    const changed = watch.takeRecords().map((m) => m.attributeName);
    expect(changed).toContain("data-theme");
    watch.disconnect();
  });

  it("stops listening to the window's resize when the pane comes back (#18)", async () => {
    const jali = make();
    const r = render(<JaliRoot jali={jali} />);
    await act(async () => {
      fireEvent.click(popOutButton(r.container, "Note 1")!);
      await Promise.resolve();
    });
    const win = open()[0]!;
    const removed = vi.spyOn(win, "removeEventListener");
    act(
      () =>
        void fireEvent.click(
          r.container.querySelector<HTMLButtonElement>(".jali-popped-out button")!,
        ),
    );
    expect(removed.mock.calls.some(([type]) => type === "resize")).toBe(true);
  });

  it("drops a window the browser gives after the workspace stopped", async () => {
    let give!: (w: Window) => void;
    vi.stubGlobal("documentPictureInPicture", {
      window: null,
      requestWindow: () => new Promise<Window>((resolve) => (give = resolve)),
    });
    const jali = make();
    const r = render(<JaliRoot jali={jali} />);
    act(() => void fireEvent.click(popOutButton(r.container, "Note 1")!));
    r.unmount();
    const late = floating();
    await act(async () => {
      give(late);
      await Promise.resolve();
    });
    expect(open()).toHaveLength(0);
  });

  it("brings an open dock back when the root unmounts", async () => {
    const jali = createJali({
      panes: [note],
      layout: row(pane(note({ n: 1 }))),
      features: [
        docks([
          dock("helper", note({ n: 2 }), { at: "right", places: ["right", "out"], open: true }),
        ]),
        popOut(),
      ],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    const first = render(<JaliRoot jali={jali} />);
    await act(async () => {
      jali.docks.move("helper", "out");
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(open()).toHaveLength(1);
    first.unmount();
    expect(open()).toHaveLength(0);
    expect(jali.docks.get("helper")?.poppedOut).toBe(false);
    render(<JaliRoot jali={jali} />);
    expect(jali.docks.get("helper")?.place).not.toBe("out");
  });

  it("pops out a closed dock: it opens in the window, as moving it to an edge opens it", async () => {
    const jali = createJali({
      panes: [note],
      layout: row(pane(note({ n: 1 }), { id: "a" }), pane(note({ n: 2 }), { id: "b" })),
      features: [
        ...defaultFeatures(),
        docks([dock("helper", note({ n: 3 }), { at: "right", places: ["right", "out"] })]),
        popOut(),
      ],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    render(<JaliRoot jali={jali} />);
    expect(jali.docks.get("helper")?.open).toBe(false);
    await act(async () => {
      expect(jali.docks.move("helper", "out").ok).toBe(true);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(jali.docks.get("helper")).toMatchObject({ open: true, place: "out" });
    const [win] = open();
    const counter = () =>
      (open()[0]?.document ?? document).querySelector<HTMLButtonElement>(
        '[data-counter="helper"]',
      )!;
    expect(counter().ownerDocument).toBe(win!.document);
    fireEvent.click(counter());
    expect(counter().textContent).toBe("helper:1");
    // The window's own close brings the dock back to its edge, its content home with its state.
    act(() => win!.close());
    expect(open()).toHaveLength(0);
    expect(jali.docks.get("helper")).toMatchObject({ open: true, at: "right" });
    expect(jali.docks.get("helper")?.place).not.toBe("out");
    expect(counter().ownerDocument).toBe(document);
    expect(counter().closest('.jali-dock[data-pane="helper"]')).not.toBeNull();
    expect(counter().textContent).toBe("helper:1");
  });
});
