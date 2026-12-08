/**
 * Keyboard focus never drops onto document.body when dividers unmount on maximise (#104)
 * or when F6 leaves full screen asynchronously (#103).
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <p>Note {params.id}</p>,
});

const size = { clientWidth: 1280, clientHeight: 640, offsetWidth: 1280, offsetHeight: 640 };
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  for (const [k, v] of Object.entries(size))
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
});
afterAll(() => {
  for (const k of Object.keys(size))
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
});

afterEach(() => {
  cleanup();
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    value: null,
  });
});

function make() {
  return createJali({
    panes: [note],
    layout: row(pane(note({ id: 1 }), { id: "note-1" }), pane(note({ id: 2 }), { id: "note-2" })),
    storage: memoryStorage(),
    size: { width: 1280, height: 640 },
    keyboard: { platform: "mac", onInvalid: () => {} },
  });
}

describe("focus recovery on maximise and full screen", () => {
  it("moves focus into the maximised pane when maximising while a divider has focus (#104)", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);

    const sep = screen.getByRole("separator");
    act(() => {
      sep.focus();
      fireEvent.focusIn(sep);
    });
    expect(document.activeElement).toBe(sep);

    act(() => {
      jali.actions.toggleZoom();
    });

    const note1 = document.querySelector('section[data-pane="note-1"]')!;
    expect(document.activeElement).not.toBe(document.body);
    expect(note1.contains(document.activeElement)).toBe(true);
  });

  it("moves focus into the next pane after F6 leaves browser full screen asynchronously (#103)", async () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);

    const note1 = document.querySelector<HTMLElement>('section[data-pane="note-1"]')!;
    const note2 = document.querySelector<HTMLElement>('section[data-pane="note-2"]')!;

    // Simulate top-layer browser full screen: while note2 is document.fullscreenElement, focusing anything outside it
    // (like note1) is ignored by the browser until exitFullscreen() resolves and clears document.fullscreenElement.
    let fsEl: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => fsEl,
    });
    note2.requestFullscreen = async () => {
      fsEl = note2;
      document.dispatchEvent(new Event("fullscreenchange"));
    };
    let finishExit!: () => void;
    document.exitFullscreen = () =>
      new Promise<void>((resolve) => {
        finishExit = () => {
          fsEl = null;
          document.body.focus();
          document.dispatchEvent(new Event("fullscreenchange"));
          resolve();
        };
      });
    const origFocus = note1.focus.bind(note1);
    note1.focus = (opts?: FocusOptions) => {
      if (fsEl && !fsEl.contains(note1)) return;
      origFocus(opts);
    };

    act(() => {
      jali.actions.focus("note-2");
    });
    act(() => {
      note2.focus();
      fireEvent.focusIn(note2);
    });
    await act(async () => {
      jali.actions.toggleFullScreen();
    });
    expect(document.fullscreenElement).toBe(note2);

    // F6 switches maximise to note-1 and starts leaving browser full screen.
    act(() => {
      fireEvent.keyDown(note2, { key: "F6" });
    });
    expect(storeOf(jali).get().view.focused).toBe("note-1");

    // Complete browser exitFullscreen asynchronously (after initial useEffect/rAF focus attempts were blocked).
    await act(async () => {
      finishExit();
      await Promise.resolve();
    });

    expect(document.activeElement).not.toBe(document.body);
    expect(note1.contains(document.activeElement)).toBe(true);
  });
});
