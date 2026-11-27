/**
 * "Is that other pane on screen?" (Trips FINDINGS 7): `jali.model().isShown(id)` and `useIsShown(id)`, true while the
 * pane is shown, false while it is behind a tab, folded, tucked or gone.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs } from "@jali/core";
import { JaliRoot, definePane, useIsShown } from "@jali/react";
import { noUrl } from "./features";

// No layout in jsdom: the workspace is told its size, as in parts.test.tsx.
const size = { clientWidth: 1400, clientHeight: 800 };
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
afterEach(cleanup);

const seen: boolean[] = [];
const Watcher = () => {
  seen.push(useIsShown("results"));
  return null;
};
const note = definePane("note", { params: { n: Number }, title: "Note", Component: () => null });
const watcher = definePane("watcher", { title: "Watcher", Component: Watcher });

function open() {
  return createJali({
    panes: [note, watcher],
    layout: row(
      pane(watcher(), { id: "map" }),
      tabs(pane(note({ n: 1 }), { id: "results" }), pane(note({ n: 2 }), { id: "other" })),
    ),
    features: noUrl(),
    storage: memoryStorage(),
    size: { width: 1400, height: 800 },
    moveFocus: false,
  });
}

describe("whether a pane is on screen", () => {
  it("is true while it is shown, false behind a tab or gone, in the model and the hook", () => {
    const jali = open();
    render(<JaliRoot jali={jali} />);
    expect(jali.model().isShown("results")).toBe(true);
    expect(seen.at(-1)).toBe(true);
    act(() => void jali.actions.focus("other"));
    expect(jali.model().isShown("results")).toBe(false);
    expect(seen.at(-1)).toBe(false);
    expect(jali.model().isShown("gone")).toBe(false);
    expect(jali.model().isShown(undefined)).toBe(false);
  });
});
