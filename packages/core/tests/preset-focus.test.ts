/**
 * A preset's `focus` names the pane people start in: it has focus when the instance opens on the preset and when the
 * preset is chosen, and on a phone it is the pane shown. Without one, or with an id the layout doesn't have, the first
 * pane does, as before.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  createJali,
  memoryStorage,
  memoryLocation,
  pane,
  row,
  tabs,
  type JaliOptions,
  type PresetOptions,
} from "@jali/core";
import { urlSync } from "../src/features/url-sync";

const item = { kind: "item", title: "Item", params: { id: Number }, width: { min: 280 } };
const ref = (id: number) => ({ kind: "item", params: { id } });
const outline = row(
  pane(ref(1), { id: "outline" }),
  pane(ref(2), { id: "reader" }),
  pane(ref(3), { id: "tools" }),
);

const tabbed = row(
  pane(ref(9), { id: "side" }),
  tabs(pane(ref(10), { id: "front" }), pane(ref(11), { id: "behind" })),
);

const PRESETS: PresetOptions[] = [
  { id: "read", label: "Read", layout: outline, focus: "reader" },
  {
    id: "plain",
    label: "Plain",
    layout: row(pane(ref(4), { id: "a" }), pane(ref(5), { id: "b" })),
  },
  { id: "stale", label: "Stale", layout: row(pane(ref(6), { id: "c" })), focus: "gone" },
  // The pane people start in is a tab behind another.
  { id: "tabbed", label: "Tabbed", layout: tabbed, focus: "behind" },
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
const shown = (jali: ReturnType<typeof open>) =>
  jali
    .model()
    .panes.filter((p) => p.where === "shown")
    .map((p) => p.id);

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

  it("is shown, not only focused, when it is a tab behind another: at start-up and when the preset is chosen", () => {
    const boot = open({ preset: "tabbed" });
    expect(focused(boot)).toBe("behind");
    expect(shown(boot)).toEqual(["side", "behind"]);
    const chosen = open({ preset: "plain" });
    chosen.actions.preset("tabbed");
    expect(focused(chosen)).toBe("behind");
    expect(shown(chosen)).toEqual(["side", "behind"]);
  });

  it("gives way to a link's layout at start-up, even one that has the pane", () => {
    // A link to the preset's panes with the other tab in front: it opens as its writer saw it.
    const location = memoryLocation();
    const writer = createJali({
      panes: [item],
      layout: tabbed,
      features: [urlSync({ location })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    expect(shown(writer)).toEqual(["side", "front"]);
    for (const size of [
      { width: 1200, height: 800 },
      { width: 390, height: 844 },
    ]) {
      const jali = open({
        preset: "tabbed",
        size,
        features: [urlSync({ location: memoryLocation(location.search()) })],
      });
      expect(focused(jali)).not.toBe("behind");
      expect(shown(jali)).not.toContain("behind");
    }
  });
});
