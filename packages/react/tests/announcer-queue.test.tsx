/**
 * The live region keeps every message (react-codex REACT-14): two said in one go are both read, a repeat is read
 * again, and one said before the region mounted is still read.
 */
import { act, cleanup, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const note = definePane("note", { title: () => "Note", Component: () => null });
const make = () =>
  createJali({
    panes: [note],
    layout: pane(note({}), { id: "a" }),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
  });
const region = () => document.querySelector('[data-testid="announcer"]')!.textContent;

describe("the live region", () => {
  it("reads two messages said in one go", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);
    act(() => {
      storeOf(jali).announce("Pane closed");
      storeOf(jali).announce("Focus on Orders");
    });
    act(() => void vi.advanceTimersByTime(50));
    expect(region()).toContain("Pane closed");
    expect(region()).toContain("Focus on Orders");
  });

  it("reads two messages said a moment apart as two sentences", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);
    act(() => storeOf(jali).announce("Showing launch 1958 ALP"));
    act(() => void vi.advanceTimersByTime(10));
    act(() => storeOf(jali).announce("Showing rocket Vanguard"));
    act(() => void vi.advanceTimersByTime(50));
    expect(region()).toBe("Showing launch 1958 ALP. Showing rocket Vanguard");
  });

  it("keeps a batch whose timer just fired if another announcement arrives before React commits it", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);
    act(() => storeOf(jali).announce("Showing launch 1958 ALP"));
    act(() => {
      vi.advanceTimersByTime(30);
      storeOf(jali).announce("Showing rocket Jupiter C JunoI");
    });
    act(() => void vi.advanceTimersByTime(50));
    expect(region()).toBe("Showing launch 1958 ALP. Showing rocket Jupiter C JunoI");
  });

  it("reads a repeat again, and a message from before it mounted", () => {
    const jali = make();
    storeOf(jali).announce("Before");
    render(<JaliRoot jali={jali} />);
    act(() => void vi.advanceTimersByTime(50));
    expect(region()).toBe("Before");
    act(() => storeOf(jali).announce("Before"));
    expect(region()).toBe("");
    act(() => void vi.advanceTimersByTime(50));
    expect(region()).toBe("Before");
  });

  it("never reads a message again when it mounts again (a pane going full screen moves it) (#18)", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);
    act(() => storeOf(jali).announce("Focus on Orders"));
    act(() => void vi.advanceTimersByTime(50));
    expect(region()).toBe("Focus on Orders");
    const section = document.querySelector<HTMLElement>('section[data-pane="a"]')!;
    let full: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => full });
    try {
      act(() => {
        full = section;
        document.dispatchEvent(new Event("fullscreenchange"));
      });
      expect(section.querySelector('[data-testid="announcer"]')).not.toBeNull();
      act(() => void vi.advanceTimersByTime(50));
      expect(region()).toBe("");
      // What is said next is read.
      act(() => storeOf(jali).announce("Pane closed"));
      act(() => void vi.advanceTimersByTime(50));
      expect(region()).toBe("Pane closed");
    } finally {
      delete (document as { fullscreenElement?: unknown }).fullscreenElement;
    }
  });

  it("under StrictMode, still reads a message from before it mounted", () => {
    const jali = make();
    storeOf(jali).announce("Before");
    render(
      <StrictMode>
        <JaliRoot jali={jali} />
      </StrictMode>,
    );
    act(() => void vi.advanceTimersByTime(50));
    expect(region()).toBe("Before");
  });
});
