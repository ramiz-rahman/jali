/** Count actual work in mounted headers. Wall time in jsdom depends on the runner and its load. */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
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
  // A fixed number of projections, even though every mounted header checks tuck availability.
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
