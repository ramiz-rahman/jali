/**
 * `openBeside(pane, ref, { focus: false })` (Trips FINDINGS 4): code that opens a link for another pane leaves focus
 * where the person is. Without it, focus goes to `pane`, the source. Either way, a pane that opens in front of its
 * source for want of room, or on a phone, is focused, since it is the one on screen.
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type JaliOptions } from "@jali/core";

const item = { kind: "item", title: "Item", params: { id: Number }, width: { min: 280 } };
const ref = (id: number) => ({ kind: "item", params: { id } });

function open(o: Partial<JaliOptions> = {}) {
  return createJali({
    panes: [item],
    layout: row(pane(ref(1), { id: "plan" }), pane(ref(2), { id: "map" })),
    storage: memoryStorage(),
    size: { width: 1600, height: 800 },
    moveFocus: false,
    ...o,
  });
}

describe("openBeside's focus", () => {
  it("goes to the source by default", () => {
    const jali = open();
    jali.actions.focus("plan");
    expect(jali.actions.openBeside("map", ref(3)).ok).toBe(true);
    expect(jali.get().view.focused).toBe("map");
  });

  it("stays where it is with focus: false", () => {
    const jali = open();
    jali.actions.focus("plan");
    const r = jali.actions.openBeside("map", ref(3), { focus: false });
    expect(r.ok).toBe(true);
    expect(jali.model().panes.some((p) => p.ref.params.id === 3 && p.where === "shown")).toBe(true);
    expect(jali.get().view.focused).toBe("plan");
  });

  it("never folds the pane focus stays in to make room, with focus: false", () => {
    // Room for two 280px panes, not three: the new pane needs a pane folded, and it must not be the focused one.
    const jali = open({ size: { width: 700, height: 800 } });
    jali.actions.focus("plan");
    const r = jali.actions.openBeside("map", ref(3), { focus: false });
    expect(r.ok).toBe(true);
    expect(jali.get().view.focused).toBe("plan");
    expect(jali.model().panes.find((p) => p.id === "plan")?.where).toBe("shown");
  });

  it("goes to the new pane on a phone, focus: false or not", () => {
    const jali = open({ size: { width: 390, height: 844 } });
    jali.actions.focus("plan");
    const r = jali.actions.openBeside("map", ref(3), { focus: false });
    expect(r.ok && jali.get().view.focused).toBe(r.ok ? r.pane : undefined);
  });
});
