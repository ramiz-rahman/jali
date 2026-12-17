/** Count actual work in mounted headers. Wall time in jsdom depends on the runner and its load. */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { definePane, JaliRoot } from "@jali/react";

const work = vi.hoisted(() => ({ resolves: 0, ranks: 0 }));
vi.mock("../../core/src/layout/fit/resolve", async (original) => {
  const mod = await original<typeof import("../../core/src/layout/fit/resolve")>();
  return {
    ...mod,
    resolve: (...args: Parameters<typeof mod.resolve>) => {
      work.resolves++;
      return mod.resolve(...args);
    },
  };
});
vi.mock("../../core/src/layout/fit/priority", async (original) => {
  const mod = await original<typeof import("../../core/src/layout/fit/priority")>();
  return {
    ...mod,
    chooseFold: (...args: Parameters<typeof mod.chooseFold>) => {
      work.ranks++;
      return mod.chooseFold(...args);
    },
  };
});

const note = definePane("note", {
  params: { id: Number },
  width: { min: 120 },
  title: ({ id }) => "Note " + id,
  Component: () => null,
});
afterEach(cleanup);

it.each([20, 50])("bounds the layout work of rendering and updating %i panes", (n) => {
  work.resolves = work.ranks = 0;
  const jali = createJali({
    panes: [note],
    layout: row(...Array.from({ length: n }, (_, id) => pane(note({ id }), { id: "t" + id }))),
    storage: memoryStorage(),
    size: { width: 1280, height: 800 },
    moveFocus: false,
  });
  const { container } = render(<JaliRoot jali={jali} />);
  const store = storeOf(jali);
  expect(container.querySelectorAll("[data-pane]")).toHaveLength(n);
  expect(store.model().visible.length).toBeLessThan(n);
  expect(work.resolves).toBeGreaterThan(0);
  expect(work.ranks).toBeGreaterThan(0);
  // A hidden frame has no action subscriptions, even in a large folded workspace.
  expect(container.querySelectorAll(".jali-pane-actions")).toHaveLength(
    store.model().visible.length,
  );
  // A fixed number of projections, independent of the number of hidden panes.
  expect(work.resolves).toBeLessThanOrEqual(8);
  expect(work.ranks).toBeLessThanOrEqual(3 * n);
  work.resolves = work.ranks = 0;
  act(() => void jali.actions.openBeside("t0", note({ id: n }), { edge: "right" }));
  expect(store.model().panes).toHaveLength(n + 1);
  expect(work.resolves).toBeGreaterThan(0);
  expect(work.resolves).toBeLessThanOrEqual(8);
  expect(work.ranks).toBeLessThanOrEqual(3 * n);
  work.resolves = work.ranks = 0;
  act(() => store.set({ area: { width: 960, height: 800 } }));
  expect(work.resolves).toBeGreaterThan(0);
  expect(work.resolves).toBeLessThanOrEqual(8);
  expect(work.ranks).toBeLessThanOrEqual(3 * n);
});

it("restores controls and current geometry when a background tab becomes visible", () => {
  const jali = createJali({
    panes: [note],
    layout: row(
      pane(note({ id: 1 }), { id: "a" }),
      tabs(pane(note({ id: 2 }), { id: "b" }), pane(note({ id: 3 }), { id: "c" })),
    ),
    storage: memoryStorage(),
    moveFocus: false,
  });
  const { container } = render(<JaliRoot jali={jali} />);
  const area = (width: number) => act(() => storeOf(jali).set({ area: { width, height: 800 } }));
  area(1000);
  const frame = (id: string) => container.querySelector<HTMLElement>(`[data-pane="${id}"]`)!;
  const buttons = (id: string) => frame(id).querySelector(".jali-pane-actions");
  expect(buttons("c")).toBeNull();
  area(1400);
  const width = frame("b").style.width;
  act(() => void jali.actions.focus("c"));
  expect(buttons("b")).toBeNull();
  expect(buttons("c")).not.toBeNull();
  expect(frame("c").style.width).toBe(width);
});
