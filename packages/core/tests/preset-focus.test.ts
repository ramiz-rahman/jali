/**
 * A preset's `focus` names the pane people start in: it has focus when the instance opens on the preset and when the
 * preset is chosen, and on a phone it is the pane shown. Without one, or with an id the layout doesn't have, the first
 * pane does, as before.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  createJali,
  memoryStorage,
  pane,
  row,
  type JaliOptions,
  type PresetOptions,
} from "@jali/core";

const item = { kind: "item", title: "Item", params: { id: Number }, width: { min: 280 } };
const ref = (id: number) => ({ kind: "item", params: { id } });
const outline = row(
  pane(ref(1), { id: "outline" }),
  pane(ref(2), { id: "reader" }),
  pane(ref(3), { id: "tools" }),
);

const PRESETS: PresetOptions[] = [
  { id: "read", label: "Read", layout: outline, focus: "reader" },
  {
    id: "plain",
    label: "Plain",
    layout: row(pane(ref(4), { id: "a" }), pane(ref(5), { id: "b" })),
  },
  { id: "stale", label: "Stale", layout: row(pane(ref(6), { id: "c" })), focus: "gone" },
];

function open(o: Partial<JaliOptions> = {}) {
  return createJali({
    panes: [item],
    presets: PRESETS,
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
    ...o,
  });
}

const focused = (jali: ReturnType<typeof open>) => jali.model().panes.find((p) => p.focused)?.id;

describe("a preset's focus", () => {
  it("is the pane that has focus when the instance opens on the preset", () => {
    expect(focused(open())).toBe("reader");
  });

  it("is the pane that has focus when the preset is chosen", () => {
    const jali = open({ preset: "plain" });
    expect(focused(jali)).toBe("a");
    jali.actions.preset("read");
    expect(focused(jali)).toBe("reader");
  });

  it("is the pane a phone shows", () => {
    const jali = open({ size: { width: 390, height: 844 } });
    const shown = jali.model().panes.filter((p) => p.where === "shown");
    expect(shown.map((p) => p.id)).toEqual(["reader"]);
  });

  it("falls back to the first pane when the layout doesn't have it", () => {
    const jali = open();
    jali.actions.preset("stale");
    expect(focused(jali)).toBe("c");
  });

  it("does not move focus for a layout the app gave instead of the preset's", () => {
    const jali = open({ layout: row(pane(ref(8), { id: "x" }), pane(ref(2), { id: "reader" })) });
    expect(focused(jali)).toBe("x");
  });
});
