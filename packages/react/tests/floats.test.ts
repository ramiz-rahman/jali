import { expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { persistLayout, storeOf, layout } from "@jali/core/adapter";
import { floats } from "../src/features/floats";

it("restores a floating pane from storage without an address and rejects corrupt geometry", () => {
  const storage = memoryStorage();
  const make = () =>
    createJali({
      panes: [{ kind: "note", title: "Note" }],
      layout: row(
        pane({ kind: "note", params: { id: 1 } }, { id: "a" }),
        pane({ kind: "note", params: { id: 2 } }, { id: "b" }),
      ),
      features: [persistLayout(), floats()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
  const first = make();
  const stop = first.start();
  const store = storeOf(first);
  const { s, ctx } = store.snapshot();
  const result = layout.hide(s.layout, s.view, "b", ctx);
  if (!result.ok) throw Error("Expected a free slot");
  const box = { pane: "b", x: 100, y: 80, width: 320, height: 240 };
  store.set({
    layout: { ...result.layout, overlay: { ...result.layout.overlay!, floats: [box] } },
  });
  stop();
  first.destroy();
  const second = make();
  expect(second.get().layout.overlay?.floats).toEqual([box]);
  expect(second.model().pane("b")?.box).toBeTruthy();
  const saved = second.get().layout;
  second.destroy();
  storage.set(
    "layout",
    JSON.stringify({
      v: 1,
      layout: { ...saved, overlay: { ...saved.overlay, floats: [{ ...box, width: -1 }] } },
    }),
  );
  const third = make();
  expect(third.get().layout.overlay?.floats).toBeUndefined();
  expect(third.model().pane("b")?.box).toBeTruthy();
  third.destroy();
});
