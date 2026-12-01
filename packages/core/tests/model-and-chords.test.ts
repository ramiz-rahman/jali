/**
 * Two pieces the instance builds on, checked on their own: the model built from a state (state/model.ts), and a key
 * chord read from its text (commands/format.ts).
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { buildModel } from "../src/state/model";
import { parseChord } from "../src/commands/format";

const card = { kind: "card", title: "Card", params: { id: Number }, width: { min: 300 } };
const c = (id: number) => ({ kind: "card", params: { id } });

describe("buildModel", () => {
  it("is the model the instance shows, from its state, and reads titles panes set", () => {
    const jali = createJali({
      panes: [card],
      layout: row(pane(c(1), { id: "a" }), tabs(pane(c(2), { id: "b" }), pane(c(3), { id: "c" }))),
      storage: memoryStorage(),
      size: { width: 700, height: 600 },
      moveFocus: false,
    });
    const store = storeOf(jali);
    const s = store.get();
    const input = {
      layout: s.layout,
      view: s.view,
      area: s.area,
      ctx: store.ctx(),
      env: store.env,
    };
    const built = buildModel(input);
    const shown = store.model();
    expect(built.panes.map((p) => p.id)).toEqual(shown.panes.map((p) => p.id));
    expect(built.visible).toEqual(shown.visible);
    expect(built.resolved.panes.map((b) => b.id)).toEqual(shown.resolved.panes.map((b) => b.id));
    expect(buildModel({ ...input, titles: { a: "Order 1" } }).title("a")).toBe("Order 1");
    jali.destroy();
  });
});

describe("parseChord", () => {
  it("reads modifiers in any order and the key last", () => {
    expect(parseChord("Shift+Mod+ArrowLeft")).toEqual(parseChord("Mod+Shift+ArrowLeft"));
    expect(parseChord("Ctrl+Alt+K")).toMatchObject({ ctrl: true, alt: true });
    expect(parseChord("Cmd+K")).toMatchObject({ mod: true });
    expect(parseChord("Option+K")).toMatchObject({ alt: true });
  });

  it("refuses a modifier it doesn't know", () => {
    expect(() => parseChord("Hyper+K")).toThrow('Unknown modifier "hyper" in "Hyper+K"');
  });
});
