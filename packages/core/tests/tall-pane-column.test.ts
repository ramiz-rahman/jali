/**
 * A pane taller than the room beside a column of two: the column folds what the room can't show. The room clips, so
 * the column's second pane, drawn below the room's bottom edge, was hidden while counted on screen: the fit judged
 * the row by its tallest pane and folded nothing. Panes side by side still stay side by side (tall-pane-folds.test.ts).
 */
import { expect, it } from "vite-plus/test";
import { column, createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";

it("a tall pane beside a column too tall for the room still folds the column", () => {
  const jali = createJali({
    panes: [
      { kind: "tall", title: "Tall", width: { min: 300 }, height: { min: 1000 } },
      { kind: "a", title: "A", width: { min: 300 }, height: { min: 300 } },
      { kind: "b", title: "B", width: { min: 300 }, height: { min: 300 } },
    ],
    layout: row(
      pane({ kind: "tall", params: {} }, { id: "tall" }),
      column(
        pane({ kind: "a", params: {} }, { id: "a" }),
        pane({ kind: "b", params: {} }, { id: "b" }),
      ),
    ),
    storage: memoryStorage(),
    size: { width: 1200, height: 500 },
    moveFocus: false,
  });
  const m = storeOf(jali).model();
  // The tall pane stays beside the column, and the column's panes share one slot.
  expect(m.visible).toHaveLength(2);
  expect(m.visible).toContain("tall");
  // Every pane shown starts inside the room (a slot beside the tall pane is as tall as it, as the row is).
  for (const { id, rect } of m.resolved.panes.filter((p) => !p.hidden))
    expect(rect.y, id).toBeLessThan(500);
  // A room tall enough shows all three.
  storeOf(jali).set({ area: { width: 1200, height: 1000 } });
  expect(storeOf(jali).model().visible).toEqual(["tall", "a", "b"]);
});
