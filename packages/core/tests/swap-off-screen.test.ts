/**
 * Swap with next trades places with the next pane on screen. A pane that isn't on screen (a tab behind another, a
 * folded or tucked pane) has none: the swap is refused. It used to swap with the first pane on screen, wherever that
 * was (`indexOf` gave -1, and -1 + 1 named the first). Found by the property tests (properties.test.ts).
 */
import { expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs, type ObjectRef } from "@jali/core";
import { layout as L } from "@jali/core/adapter";

const item = (id: number): ObjectRef => ({ kind: "item", params: { id } });

it("swap with next refuses a pane that isn't on screen, and moves nothing", () => {
  const jali = createJali({
    panes: [{ kind: "item", title: "Item", params: { id: Number }, width: { min: 200 } }],
    layout: row(pane(item(1), { id: "a" }), item(2), tabs(item(3), pane(item(4), { id: "back" }))),
    storage: memoryStorage(),
    size: { width: 1400, height: 800 },
    moveFocus: false,
  });
  const before = L.tree.shape(jali.getLayout().root);
  expect(jali.actions.swapWithNext("back")).toMatchObject({ ok: false, reason: "nothing-to-do" });
  expect(L.tree.shape(jali.getLayout().root)).toBe(before);
  // A pane on screen still swaps with the next.
  expect(jali.actions.swapWithNext("a").ok).toBe(true);
});
