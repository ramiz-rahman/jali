/**
 * A resize paints panes straight onto the DOM, past React (`Panes`), and React writes a style only when its own last
 * render differs. So a frame that renders again at a size React has written before must still be painted: whatever the
 * run of sizes, each pane on screen is where `placement` puts it.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { placement, storeOf } from "@jali/core/adapter";
import { JaliRoot, definePane } from "@jali/react";

afterEach(cleanup);

const seeded = (seed: number) => (below: number) => (seed = (seed * 48271) % 2147483647) % below;

function mount(mins: number[]) {
  const kinds = mins.map((min, i) =>
    definePane(`k${i}`, {
      params: {},
      title: () => `Pane ${i}`,
      width: { min, comfortable: min + 80 },
      Component: () => <p>{i}</p>,
    }),
  );
  const jali = createJali({
    panes: kinds,
    layout: row(...kinds.map((kind, i) => pane(kind({}), { id: `p${i}` }))),
    storage: memoryStorage(),
    size: { width: 1500, height: 700 },
    moveFocus: false,
  });
  render(<JaliRoot jali={jali} />);
  return storeOf(jali);
}

const box = (id: string, x: number, width: number) => `${id} ${x.toFixed(1)}+${width.toFixed(1)}`;

/** The box each pane's own style gives it. */
const drawn = (ids: string[]) =>
  ids.map((id) => {
    const { left, width } = document.querySelector<HTMLElement>(`[data-pane="${id}"]`)!.style;
    return box(id, parseFloat(left), parseFloat(width));
  });

it("keeps every pane where it is placed through a run of resizes", () => {
  const next = seeded(7);
  for (let run = 0; run < 14; run++) {
    const mins = Array.from({ length: 3 + next(3) }, () => 200 + next(12) * 20);
    const store = mount(mins);
    const widths = [1500];
    for (let step = 0; step < 12; step++) {
      widths.push(420 + next(90) * 16);
      act(() =>
        store.measure({
          area: { width: widths.at(-1)!, height: 700 },
          dir: "ltr",
          hinge: undefined,
        }),
      );
      const { area, view, stackShare } = store.get();
      const { frames } = placement(store.model(), view, {
        area,
        page: false,
        keyboardUp: false,
        share: stackShare,
      });
      const shown = frames.filter((f) => !f.hidden);
      expect(drawn(shown.map((f) => f.node.id)), `mins ${mins}, widths ${widths}`).toEqual(
        shown.map((f) => box(f.node.id, f.rect.x, f.rect.width)),
      );
    }
    cleanup();
  }
});
