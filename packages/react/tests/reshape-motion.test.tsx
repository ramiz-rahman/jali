/**
 * The reshape slide ends (react-codex REACT-8): the workspace holds `is-reshaping` (which hides the dividers) only
 * while the slide plays, after one reshape and after two in a row.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, render } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const { Activity } = React as unknown as {
  Activity: React.ComponentType<{ mode: "visible" | "hidden"; children: React.ReactNode }>;
};

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: () => null,
});

describe("the reshape slide", () => {
  it("ends after one reshape, and after two in a row", () => {
    const jali = createJali({
      panes: [note],
      layout: row(...[1, 2, 3, 4].map((id) => pane(note({ id }), { id: `n${id}` }))),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    render(<JaliRoot jali={jali} />);
    const ws = () => document.querySelector(".jali-layout")!;
    const reshape = () =>
      act(() => storeOf(jali).set({ reshapes: storeOf(jali).get().reshapes + 1 }));
    reshape();
    expect(ws().classList.contains("is-reshaping")).toBe(true);
    act(() => void vi.advanceTimersByTime(300));
    expect(ws().classList.contains("is-reshaping")).toBe(false);
    reshape();
    act(() => void vi.advanceTimersByTime(100));
    reshape();
    act(() => void vi.advanceTimersByTime(300));
    expect(ws().classList.contains("is-reshaping")).toBe(false);
  });

  // React 19's <Activity> (none in 18): hidden, its effects are cleaned up; shown again, they run again.
  it.skipIf(!Activity)("ends when hidden mid-slide and shown again (#18)", () => {
    const jali = createJali({
      panes: [note],
      layout: row(...[1, 2].map((id) => pane(note({ id }), { id: `n${id}` }))),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    const at = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <JaliRoot jali={jali} />
      </Activity>
    );
    const { rerender } = render(at("visible"));
    const ws = () => document.querySelector(".jali-layout")!;
    act(() => storeOf(jali).set({ reshapes: storeOf(jali).get().reshapes + 1 }));
    expect(ws().classList.contains("is-reshaping")).toBe(true);
    act(() => void vi.advanceTimersByTime(100));
    rerender(at("hidden"));
    act(() => void vi.advanceTimersByTime(300));
    rerender(at("visible"));
    act(() => void vi.advanceTimersByTime(300));
    expect(ws().classList.contains("is-reshaping")).toBe(false);
  });

  it("cancels in-flight pane transitions when .is-reshaping comes off (#105)", () => {
    const css = readFileSync(join(__dirname, "../src/styles/pane.css"), "utf8");
    expect(css).toMatch(/\.jali-pane\s*\{[^}]*transition:\s*none;/);
  });
});
