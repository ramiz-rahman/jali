/**
 * Closing the focused pane moves focus to the pane focused before it, and shows that pane: with one pane at a time on
 * screen, the fit had kept the other pane in front and left focus on one folded behind it. Found by the property
 * tests (properties.test.ts).
 */
import { expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";

it("closing the focused pane shows the pane focus moves to", () => {
  const jali = createJali({
    panes: [
      { kind: "list", title: "List", width: { min: 260 } },
      { kind: "item", title: "Item", params: { id: Number }, width: { min: 320 } },
    ],
    layout: row(
      pane({ kind: "list", params: {} }, { id: "list" }),
      pane({ kind: "item", params: { id: 1 } }, { id: "item" }),
    ),
    storage: memoryStorage(),
    size: { width: 1400, height: 800 },
    moveFocus: false,
  });
  jali.start();
  jali.actions.changeSettings({ paneCap: 1 });
  jali.actions.openBeside("item", { kind: "item", params: { id: 2 } }, { edge: "left" });
  const opened = jali.get().view.focused!;
  jali.actions.close(opened);
  const { focused } = jali.get().view;
  expect(focused).toBe("item");
  expect(storeOf(jali).model().visible).toEqual(["item"]);
});
