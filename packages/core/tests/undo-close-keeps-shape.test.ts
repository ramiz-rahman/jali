/**
 * Undo of a close puts the pane back as it was beside what it left: the reset size of the pane that took its room
 * (a split that closed down to one pane folds that pane into its parent, which drops the split's sizes), and a row
 * that scrolls stays one that scrolls. Found by the property tests (properties.test.ts).
 */
import { expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type ObjectRef } from "@jali/core";
import { storeOf, layout as L } from "@jali/core/adapter";

const item = (id: number): ObjectRef => ({ kind: "item", params: { id } });
const kinds = [
  { kind: "list", title: "List", width: { min: 260 } },
  { kind: "item", title: "Item", params: { id: Number }, width: { min: 320 } },
  { kind: "wide", title: "Wide", width: { min: 520 } },
];
const make = (layout: Parameters<typeof createJali>[0]["layout"]) =>
  createJali({
    panes: kinds,
    layout,
    storage: memoryStorage(),
    size: { width: 1400, height: 800 },
    moveFocus: false,
  });
const node = (jali: ReturnType<typeof make>, id: string) =>
  L.tree.panes(jali.getLayout().root).find((p) => p.id === id)!;

it("undo of a close keeps the reset size of the pane beside it", () => {
  const jali = make(
    row(pane({ kind: "list", params: {} }, { id: "l" }), pane(item(1), { id: "one" })),
  );
  const store = storeOf(jali);
  const d = store.model().resolved.dividers[0]!;
  store.actions.resizeDivider(d.parentId, d.index, -1);
  const before = node(jali, "one");
  expect(before.base).toBeDefined();
  expect(jali.actions.close("l").ok).toBe(true);
  expect(jali.actions.undo().ok).toBe(true);
  const after = node(jali, "one");
  expect(after.base).toEqual(before.base);
  expect(!!after.userSized).toBe(!!before.userSized);
  // Reset goes back to the size the layout gave, not to an even share.
  const shape = () => store.model().resolved.panes.map((b) => Math.round(b.rect.width));
  const fresh = make(
    row(pane({ kind: "list", params: {} }, { id: "l" }), pane(item(1), { id: "one" })),
  );
  const want = storeOf(fresh)
    .model()
    .resolved.panes.map((b) => Math.round(b.rect.width));
  const e = store.model().resolved.dividers[0]!;
  store.actions.resetDivider(e.parentId, e.index);
  expect(shape()).toEqual(want);
});
