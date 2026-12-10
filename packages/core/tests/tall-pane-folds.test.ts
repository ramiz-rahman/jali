/**
 * A room too short for a pane's least height folds no more than it has to: a fold puts panes one above another no
 * more than side by side, so it can't make a room taller. Panes that fit side by side stay side by side, and the one
 * too tall is drawn at its least height, as one alone in such a room is. It used to fold every pane into one group,
 * however wide the room. Found by the property tests (properties.test.ts).
 */
import { expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";

it("a pane taller than the room doesn't fold panes that fit side by side", () => {
  const jali = createJali({
    panes: [
      { kind: "list", title: "List", width: { min: 260 } },
      { kind: "item", title: "Item", width: { min: 320 } },
      { kind: "wide", title: "Wide", width: { min: 520 }, height: { min: 300 } },
    ],
    layout: row(
      pane({ kind: "list", params: {} }, { id: "list" }),
      pane({ kind: "item", params: {} }, { id: "item" }),
      pane({ kind: "wide", params: {} }, { id: "wide" }),
    ),
    storage: memoryStorage(),
    size: { width: 1400, height: 290 },
    moveFocus: false,
  });
  expect(storeOf(jali).model().visible).toEqual(["list", "item", "wide"]);
  // A room too narrow still folds.
  storeOf(jali).set({ area: { width: 800, height: 290 } });
  expect(storeOf(jali).model().visible.length).toBeLessThan(3);
});
