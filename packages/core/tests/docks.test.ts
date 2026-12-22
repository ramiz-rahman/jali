/**
 * Core Docks (#100): app-lifetime panes at the workspace's edges, outside the layout tree.
 * Covers all 13 rules: places, corners, shared-edge tabs, sizing, fit order ("the work wins"), single floating dock,
 * pop-out availability, phone sheet, unified focus order, opening into layout, personal storage, maximise/full-screen,
 * unsaved-work guard, and layout independence.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, listCommands, type DockEvent } from "../src";
import { coreDocks, definePageEngine, dock, popOutFeature, storeOf } from "../src/adapter";
import { buildSearch } from "../src/url/search";
import { flushPaneState } from "../src/boot";
import type { PopOutWindow } from "../src/features/pop-out";
import { serviceOf } from "../src/features/feature";
import { definePane } from "./fixtures/kinds";

const Nothing = () => null;

const work = definePane("work", {
  params: { id: Number },
  title: ({ id }) => `Work ${id}`,
  width: { min: 300, comfortable: 420 },
  height: { min: 200, comfortable: 320 },
  Component: Nothing,
});

const assistant = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  width: { min: 240, comfortable: 320 },
  height: { min: 160, comfortable: 220 },
  Component: Nothing,
});

const inspector = definePane("inspector", {
  params: {},
  title: () => "Inspector",
  width: { min: 220, comfortable: 280 },
  height: { min: 160, comfortable: 200 },
  Component: Nothing,
});

const consolePane = definePane("console", {
  params: {},
  title: () => "Console",
  width: { min: 220, comfortable: 280 },
  height: { min: 140, comfortable: 180 },
  Component: Nothing,
});

function make(
  extra: Partial<Parameters<typeof createJali>[0]> = {},
  dockDefs = [
    dock("assistant", assistant({}), {
      at: "right",
      places: ["right", "bottom", "float", "out"],
      size: { width: { max: 0.5 }, height: { max: 0.5 } },
    }),
    dock("inspector", inspector({}), {
      at: "right",
      places: ["left", "right", "bottom", "float"],
    }),
    dock("console", consolePane({}), {
      at: "bottom",
      places: ["bottom", "top", "float"],
    }),
  ],
) {
  return createJali({
    panes: [work, assistant, inspector, consolePane],
    presets: [
      { id: "one", label: "One", layout: row(pane(work({ id: 1 }), { id: "w1" })) },
      {
        id: "two",
        label: "Two",
        layout: row(pane(work({ id: 1 }), { id: "w1" }), pane(work({ id: 2 }), { id: "w2" })),
      },
    ],
    features: [coreDocks(dockDefs)],
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
    ...extra,
  });
}

describe("docks feature", () => {
  it("refuses dock actions as unavailable when docks() is not enabled", () => {
    const jali = createJali({
      panes: [work],
      layout: row(pane(work({ id: 1 }), { id: "w1" })),
      storage: memoryStorage(),
      size: { width: 1000, height: 700 },
      moveFocus: false,
    });
    expect(jali.docks.list()).toEqual([]);
    expect(jali.docks.get("assistant")).toBeUndefined();
    expect(jali.docks.open("assistant")).toEqual({ ok: false, reason: "unavailable" });
    expect(jali.docks.move("assistant", "bottom")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("opens, closes, toggles, emits dock events, and never mutates the layout tree or fires layout events", () => {
    const jali = make();
    const layoutEvents: unknown[] = [];
    const dockEvents: DockEvent[] = [];
    jali.on("layout", (e) => layoutEvents.push(e));
    jali.on("dock", (e) => dockEvents.push({ id: e.id, open: e.open, at: e.at }));

    const beforeLayout = jali.getLayout();
    expect(jali.docks.get("assistant")?.open).toBe(false);

    expect(jali.docks.toggle("assistant").ok).toBe(true);
    expect(jali.docks.get("assistant")).toMatchObject({
      id: "assistant",
      open: true,
      at: "right",
      place: "right",
      floating: false,
      poppedOut: false,
    });
    expect(jali.getLayout()).toBe(beforeLayout);
    expect(layoutEvents).toEqual([]);
    expect(dockEvents).toEqual([{ id: "assistant", open: true, at: "right" }]);

    // Switching presets keeps the dock open and untouched.
    expect(jali.actions.preset("two").ok).toBe(true);
    expect(jali.docks.get("assistant")?.open).toBe(true);
    expect(jali.docks.get("assistant")?.at).toBe("right");

    // Closing fires dock event and leaves layout untouched.
    expect(jali.docks.close("assistant").ok).toBe(true);
    expect(jali.docks.get("assistant")?.open).toBe(false);
    expect(dockEvents.at(-1)).toEqual({ id: "assistant", open: false, at: "right" });
  });

  it("gives side docks full height (owning corners) and puts top/bottom docks between them", () => {
    const jali = make({ gap: 6, inset: 0 });
    jali.docks.open("assistant"); // right, 320px
    jali.docks.open("console"); // bottom, 180px

    const d = storeOf(jali).model().docks!;
    const right = d.slots.find((s) => s.edge === "right")!;
    const bottom = d.slots.find((s) => s.edge === "bottom")!;
    expect(right.rect).toEqual({ x: 1200 - 320, y: 0, width: 320, height: 800 });
    expect(bottom.rect).toEqual({
      x: 0,
      y: 800 - 180,
      width: 1200 - 320 - 6,
      height: 180,
    });
    expect(d.middle).toEqual({
      x: 0,
      y: 0,
      width: 1200 - 320 - 6,
      height: 800 - 180 - 6,
    });
  });

  it("groups two open docks on the same edge as tabs and switches active tab", () => {
    const jali = make();
    jali.docks.open("assistant");
    jali.docks.open("inspector");

    let slot = storeOf(jali)
      .model()
      .docks!.slots.find((s) => s.edge === "right")!;
    expect(slot.panes).toEqual(["assistant", "inspector"]);
    expect(slot.active).toBe("inspector");

    serviceOf(storeOf(jali).env, "docks")!.activate(storeOf(jali), "assistant");
    slot = storeOf(jali)
      .model()
      .docks!.slots.find((s) => s.edge === "right")!;
    expect(slot.active).toBe("assistant");
  });

  it("enforces the fit order: docks shrink to min, then float before layout panes fold; widen reverses it", () => {
    const jali = make({ preset: "two", size: { width: 1000, height: 700 } });
    // Layout 'two' has 2 panes with min 300 each + 6px gap = 606px minimum.
    jali.docks.open("assistant"); // right, default 320px, min 240px.
    // At 1000px: avail = 1000 - 606 = 394 >= 326 -> docked at 320px.
    expect(storeOf(jali).model().docks!.slots[0]?.size).toBe(320);
    expect(storeOf(jali).model().folded).toEqual([]);

    // Shrink to 880px: avail = 880 - 606 = 274 (between 246 and 326) -> dock shrinks to 268px, layout still unfolded!
    storeOf(jali).set({ area: { width: 880, height: 700 } });
    expect(storeOf(jali).model().docks!.slots[0]?.size).toBe(268);
    expect(storeOf(jali).model().folded).toEqual([]);

    // Shrink to 760px: avail = 760 - 606 = 154 < 246 -> dock floats (forced), chosen `at` stays "right", layout STILL unfolded!
    storeOf(jali).set({ area: { width: 760, height: 700 } });
    expect(jali.docks.get("assistant")).toMatchObject({
      at: "right",
      place: "float",
      floating: true,
    });
    expect(storeOf(jali).model().docks!.floating).toMatchObject({ id: "assistant", forced: true });
    expect(storeOf(jali).model().folded).toEqual([]);

    // Shrink further to 520px (still > phone if phone.below is lower, or test at 600px with min 300+300=606):
    storeOf(jali).set({ area: { width: 600, height: 700 } });
    expect(storeOf(jali).model().folded.length).toBeGreaterThan(0);
    expect(storeOf(jali).model().docks!.floating?.id).toBe("assistant");

    // Widen back to 760px: layout unfolds FIRST while dock stays floating!
    storeOf(jali).set({ area: { width: 760, height: 700 } });
    expect(storeOf(jali).model().folded).toEqual([]);
    expect(storeOf(jali).model().docks!.floating?.id).toBe("assistant");

    // Widen back to 1000px: dock returns to its chosen edge ("right")!
    storeOf(jali).set({ area: { width: 1000, height: 700 } });
    expect(jali.docks.get("assistant")).toMatchObject({
      at: "right",
      place: "right",
      floating: false,
    });
  });

  it("allows at most one floating dock at a time and refuses disallowed places / unavailable pop-out", () => {
    const jali = make();
    // Assistant disallows "left".
    expect(jali.docks.move("assistant", "left")).toEqual({ ok: false, reason: "not-allowed" });
    // Pop-out unavailable without popOut() feature.
    expect(jali.docks.move("assistant", "out")).toEqual({ ok: false, reason: "unavailable" });

    // Float assistant, then float inspector -> assistant returns to its edge ("right").
    expect(jali.docks.move("assistant", "float").ok).toBe(true);
    expect(jali.docks.get("assistant")?.floating).toBe(true);

    expect(jali.docks.move("inspector", "float").ok).toBe(true);
    expect(jali.docks.get("inspector")?.floating).toBe(true);
    expect(jali.docks.get("assistant")).toMatchObject({ at: "right", floating: false });
  });

  it("renders open docks as a phone sheet below phone.below while preserving chosen place", () => {
    const jali = make({ size: { width: 1200, height: 800 } });
    jali.docks.open("assistant");
    storeOf(jali).set({ area: { width: 420, height: 760 } });
    expect(storeOf(jali).model().onePane).toBe(true);
    expect(storeOf(jali).model().docks!.sheet).toEqual({ id: "assistant", panes: ["assistant"] });
    expect(jali.docks.get("assistant")).toMatchObject({ at: "right", place: "sheet" });

    // Widening restores docked right edge.
    storeOf(jali).set({ area: { width: 1200, height: 800 } });
    expect(jali.docks.get("assistant")).toMatchObject({ at: "right", place: "right" });
  });

  it("includes open docks in F6 cycle, directional focus, and ⌘K commands", () => {
    const jali = make();
    jali.docks.move("inspector", "left");
    jali.docks.open("assistant"); // right

    // Start focused on w1; focusDirection left reaches inspector, right from w1 reaches assistant.
    jali.actions.focus("w1");
    expect(jali.get().view.focused).toBe("w1");
    storeOf(jali).actions.focusDirection("left");
    expect(jali.get().view.focused).toBe("inspector");
    storeOf(jali).actions.focusDirection("right");
    expect(jali.get().view.focused).toBe("w1");
    storeOf(jali).actions.focusDirection("right");
    expect(jali.get().view.focused).toBe("assistant");

    // F6 cycle visits left -> layout -> right -> wraps.
    storeOf(jali).actions.focusCycle(1);
    expect(jali.get().view.focused).toBe("inspector");

    // Commands in ⌘K include toggle and allowed places.
    const titles = listCommands(jali).map((c) => c.title);
    expect(titles).toContain("Toggle Assistant");
    expect(titles).toContain("Move Assistant to the bottom");
    expect(titles).toContain("Float Assistant");
    expect(titles).not.toContain("Move Assistant to the left");
  });

  it("opens links from a dock into the layout without splitting the dock", () => {
    const jali = make();
    jali.docks.open("assistant");
    const res = jali.actions.openBeside("assistant", work({ id: 99 }));
    expect(res.ok).toBe(true);
    expect(jali.model().panes.some((p) => p.ref.kind === "work" && p.ref.params.id === 99)).toBe(
      true,
    );
    // Assistant is still a single dock, outside the layout tree.
    expect(jali.model().panes.some((p) => p.id === "assistant")).toBe(false);
  });

  it.each(["assistant", "w2"])(
    "revealing a tuck behind maximised %s only carries layout zoom (#197)",
    (zoom) => {
      const jali = make({ preset: "two" });
      expect(jali.actions.tuck("w1").ok).toBe(true);
      jali.docks.open("assistant");
      expect(jali.actions.toggleZoom(zoom).ok).toBe(true);
      expect(jali.actions.focus("w1").ok).toBe(true);
      expect(jali.get().view.focused).toBe("w1");
      expect(jali.get().view.zoomed).toBe(zoom === "assistant" ? undefined : "w1");
      expect(jali.model().isShown("w1")).toBe(true);
      jali.destroy();
    },
  );

  it("supports maximise and full screen on an open dock and keeps personal storage across reloads", () => {
    const storage = memoryStorage();
    const jali = make({ storage });
    jali.docks.open("assistant");
    jali.docks.resize("assistant", { width: 400 });

    expect(jali.actions.toggleZoom("assistant").ok).toBe(true);
    expect(jali.get().view.zoomed).toBe("assistant");
    expect(storeOf(jali).model().docks!.zoomed).toBe("assistant");

    expect(jali.actions.toggleZoom("assistant").ok).toBe(true);
    expect(jali.get().view.zoomed).toBeUndefined();

    expect(jali.actions.toggleFullScreen("assistant").ok).toBe(true);
    expect(storeOf(jali).get().fullScreen).toBe("assistant");
    expect(jali.actions.toggleFullScreen().ok).toBe(true);
    expect(storeOf(jali).get().fullScreen).toBeUndefined();

    // Persistence across reloads:
    const stop = jali.start();
    jali.docks.move("assistant", "bottom");
    jali.docks.resize("assistant", { height: 260 });
    stop();

    const jali2 = make({ storage });
    expect(jali2.docks.get("assistant")).toMatchObject({
      open: true,
      at: "bottom",
      size: { width: 400, height: 260 },
    });
  });

  it("keeps a size on each axis: the width at the sides, the height at the top or bottom, and both floating", () => {
    const jali = make();
    const store = storeOf(jali);
    const slot = () => store.model().docks!.slots.find((sl) => sl.panes.includes("assistant"));
    jali.docks.open("assistant");
    expect(jali.docks.resize("assistant", { width: 400 }).ok).toBe(true);
    expect(slot()).toMatchObject({ edge: "right", size: 400 });

    // At the bottom it takes its own height (the kind's comfortable 220), not the 400 it was given as a width.
    jali.docks.move("assistant", "bottom");
    expect(slot()).toMatchObject({ edge: "bottom", size: 220 });
    jali.docks.resize("assistant", { height: 260 });
    expect(slot()).toMatchObject({ edge: "bottom", size: 260 });

    // Back at the side it has its width again; floating, it is that width by that height.
    jali.docks.move("assistant", "right");
    expect(slot()).toMatchObject({ edge: "right", size: 400 });
    jali.docks.move("assistant", "float");
    expect(store.model().docks!.floating!.rect).toMatchObject({ width: 400, height: 260 });
    expect(jali.docks.get("assistant")?.size).toEqual({ width: 400, height: 260 });

    // Each axis is clamped to its own bounds: the height to half of Jali's 800 px, the width to its kind's minimum.
    jali.docks.resize("assistant", { width: 10, height: 2000 });
    expect(jali.docks.get("assistant")?.size).toEqual({ width: 240, height: 400 });
  });

  it("refuses a size that isn't a width or a height in pixels, and changes nothing", () => {
    const jali = make();
    jali.docks.open("assistant");
    const before = storeOf(jali).get().docks;
    for (const size of [
      400,
      {},
      { width: -1 },
      { width: 300, height: Number.NaN },
      { depth: 3 },
      null,
    ]) {
      expect(jali.docks.resize("assistant", size as never)).toMatchObject({
        ok: false,
        reason: "invalid",
      });
    }
    expect(storeOf(jali).get().docks).toBe(before);
  });

  it("reads back only a size on each axis; a size of one number, from before, is dropped", () => {
    const stored = (size: unknown) =>
      make({
        storage: memoryStorage({
          docks: JSON.stringify({ assistant: { open: true, at: "right", size } }),
        }),
      }).docks.get("assistant")?.size;
    expect(stored(420)).toEqual({ width: 320, height: 220 });
    expect(stored({ width: 420, height: "tall" })).toEqual({ width: 420, height: 220 });
    expect(stored({ height: 300 })).toEqual({ width: 320, height: 300 });
  });

  it("resets the size on the axis a divider sizes, and keeps the other", () => {
    const jali = make();
    const store = storeOf(jali);
    jali.docks.open("assistant");
    jali.docks.resize("assistant", { width: 400, height: 260 });
    store.env.docks!.resetSize(store, "assistant");
    expect(store.get().docks?.byId.assistant?.size).toEqual({ height: 260 });
    jali.docks.move("assistant", "bottom");
    store.env.docks!.resetSize(store, "assistant");
    expect(store.get().docks?.byId.assistant?.size).toBeUndefined();
    const before = store.get().docks;
    store.env.docks!.resetSize(store, "assistant");
    expect(store.get().docks).toBe(before);
  });

  it("preserves dock pane state across preset switches and asks before closing a dock with unsaved work", () => {
    const jali = make();
    jali.docks.open("assistant");
    storeOf(jali).actions.setPaneState("assistant", "draft", "hello");
    storeOf(jali).actions.setUnsaved("assistant", "unsaved reply");

    // Switching preset keeps dock state and unsaved work intact.
    jali.actions.preset("two");
    expect(storeOf(jali).get().paneState.assistant?.draft).toBe("hello");
    expect(jali.get().unsaved.assistant).toBe("unsaved reply");

    // Closing asks to discard unsaved work!
    const res = jali.docks.close("assistant");
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("unsaved");
    expect(jali.docks.get("assistant")?.open).toBe(true);

    // Discarding closes the dock and clears unsaved work.
    storeOf(jali).actions.discardAndContinue();
    expect(jali.docks.get("assistant")?.open).toBe(false);
    expect(jali.get().unsaved.assistant).toBeUndefined();
  });

  it("preserves dock-owned pane state across boot when recreating an instance with the same storage", () => {
    const storage = memoryStorage();
    const jali1 = make({ storage });
    jali1.docks.open("assistant");
    storeOf(jali1).actions.setPaneState("assistant", "draft", "saved draft");
    flushPaneState(storeOf(jali1));

    const jali2 = make({ storage });
    expect(storeOf(jali2).get().paneState.assistant?.draft).toBe("saved draft");
  });

  it("coordinates move(id, 'out') and the palette command with popOutWindow and restores on failure", async () => {
    let popped: string | undefined;
    let shouldOpen = true;
    const open = vi.fn(async (_store, id: string) => {
      if (!shouldOpen) return false;
      popped = id;
      return true;
    });
    const close = vi.fn(() => {
      popped = undefined;
    });
    const win: PopOutWindow = {
      can: () => true,
      open,
      close,
      pane: () => popped,
    };

    const jali = make({
      features: [
        coreDocks([
          dock("assistant", assistant({}), {
            at: "right",
            places: ["right", "bottom", "float", "out"],
          }),
        ]),
        popOutFeature(win),
      ],
    });

    // If popOutWindow.open() fails, the dock stays at its edge and is not marked popped out.
    jali.docks.open("assistant");
    shouldOpen = false;
    expect(jali.docks.move("assistant", "out").ok).toBe(true);
    await Promise.resolve();
    expect(open).toHaveBeenCalledTimes(1);
    expect(jali.docks.get("assistant")).toMatchObject({ open: true, at: "right", place: "right" });

    // When popOutWindow.open() succeeds, the dock becomes popped out and emits a dock event.
    shouldOpen = true;
    const events: DockEvent[] = [];
    jali.on("dock", (e) => events.push(e));
    expect(jali.docks.move("assistant", "out").ok).toBe(true);
    // Not marked popped out before the window resolves.
    expect(jali.docks.get("assistant")?.place).toBe("right");
    await Promise.resolve();
    expect(open).toHaveBeenCalledTimes(2);
    expect(jali.docks.get("assistant")).toMatchObject({ open: true, at: "right", place: "out" });
    expect(events).toContainEqual(
      expect.objectContaining({ id: "assistant", open: true, at: "out" }),
    );

    // Moving back to an edge closes the pop-out window.
    expect(jali.docks.move("assistant", "bottom").ok).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
    expect(jali.docks.get("assistant")).toMatchObject({
      open: true,
      at: "bottom",
      place: "bottom",
    });

    // The ⌘K command also goes through popOutWindow.open().
    const popCmd = listCommands(jali).find((c) => c.id === "dock.assistant.out");
    expect(popCmd).toBeDefined();
    popCmd!.run();
    await Promise.resolve();
    expect(open).toHaveBeenCalledTimes(3);
    expect(jali.docks.get("assistant")).toMatchObject({ open: true, at: "bottom", place: "out" });

    // Closing a popped-out dock closes the pop-out window.
    expect(jali.docks.close("assistant").ok).toBe(true);
    expect(close).toHaveBeenCalledTimes(2);
    expect(jali.docks.get("assistant")?.open).toBe(false);
  });

  it("popping out the dock the person is in hands focus to the pane they were in before, as closing it does", async () => {
    let popped: string | undefined;
    const win: PopOutWindow = {
      can: () => true,
      open: async (_store, id) => {
        popped = id;
        return true;
      },
      close: () => {
        popped = undefined;
      },
      pane: () => popped,
    };
    const jali = make({
      features: [
        coreDocks([dock("assistant", assistant({}), { at: "right", places: ["right", "out"] })]),
        popOutFeature(win),
      ],
    });
    const before = storeOf(jali).model().visible.at(-1)!;
    jali.actions.focus(before);
    jali.docks.open("assistant");
    expect(jali.get().view.focused).toBe("assistant");

    jali.docks.move("assistant", "out");
    await Promise.resolve();
    expect(jali.docks.get("assistant")?.place).toBe("out");
    expect(jali.get().view.focused).toBe(before);

    // Its window closes: the dock is back at its edge, and the person is still where they were.
    storeOf(jali).env.docks!.returnFromPopOut(storeOf(jali), "assistant");
    expect(jali.docks.get("assistant")?.place).toBe("right");
    expect(jali.get().view.focused).toBe(before);
  });

  it("refuses split, newTab, and addTab on a focused dock without throwing (#121)", () => {
    const jali = make({
      launcher: definePane("launcher", { params: {}, title: "New", Component: Nothing }),
    });
    jali.docks.open("assistant");
    expect(jali.get().view.focused).toBe("assistant");
    expect(storeOf(jali).model().pane("assistant")).toBeUndefined();
    expect(storeOf(jali).model().title("assistant")).toBe("Assistant");

    expect(jali.actions.split().ok).toBe(false);
    expect(jali.actions.split("assistant").ok).toBe(false);
    expect(jali.actions.newTab().ok).toBe(false);
    expect(jali.actions.addTab("assistant", work({ id: 5 })).ok).toBe(false);
  });

  it("routes ⌘K Pop out pane through dock pop-out rules and refuses docks without 'out' (#120)", async () => {
    let popped: string | undefined;
    const open = vi.fn(async (_store: unknown, id: string) => {
      popped = id;
      return true;
    });
    const win: PopOutWindow = {
      can: () => true,
      open,
      close: () => {
        popped = undefined;
      },
      pane: () => popped,
    };
    const jali = make({
      features: [
        coreDocks([
          dock("assistant", assistant({}), { at: "right", places: ["right", "float", "out"] }),
          dock("inspector", inspector({}), { at: "right", places: ["right", "float"] }),
        ]),
        popOutFeature(win),
      ],
    });

    // Inspector disallows "out", so generic "Pop out pane" is disabled for it.
    jali.docks.open("inspector");
    const popForInspector = listCommands(jali).find((c) => c.id === "pane.pop_out");
    expect(popForInspector?.disabled).toBe(true);

    // Assistant allows "out", so generic "Pop out pane" delegates to docks.move("assistant", "out").
    jali.docks.open("assistant");
    const popForAssistant = listCommands(jali).find((c) => c.id === "pane.pop_out");
    expect(popForAssistant?.disabled).toBeFalsy();
    popForAssistant!.run();
    await Promise.resolve();
    expect(open).toHaveBeenCalledTimes(1);
    expect(jali.docks.get("assistant")?.place).toBe("out");
  });

  it("never writes a maximised dock into the URL address (#122)", () => {
    const jali = make();
    const before = buildSearch("", storeOf(jali).get());
    jali.docks.open("assistant");
    expect(jali.actions.toggleZoom("assistant").ok).toBe(true);
    expect(jali.get().view.zoomed).toBe("assistant");
    const after = buildSearch("", storeOf(jali).get());
    expect(after).toBe(before);
    expect(new URLSearchParams(after).get("zoom")).toBeNull();
  });

  it("shares floating dock tabs across all open docks that cannot fit on their edges (#123)", () => {
    const jali = make({ preset: "two", size: { width: 760, height: 700 } });
    // Two work panes need 606px, so neither assistant (240px) nor inspector (220px) fits on an edge.
    jali.docks.open("assistant");
    jali.docks.open("inspector");

    const d = storeOf(jali).model().docks!;
    expect(d.floating).toMatchObject({
      id: "inspector",
      panes: ["assistant", "inspector"],
      forced: true,
    });
    expect(jali.docks.get("assistant")).toMatchObject({
      open: true,
      place: "float",
      floating: true,
    });
    expect(jali.docks.get("inspector")).toMatchObject({
      open: true,
      place: "float",
      floating: true,
    });

    // Activating assistant switches the active floating tab to it.
    serviceOf(storeOf(jali).env, "docks")!.activate(storeOf(jali), "assistant");
    expect(storeOf(jali).model().docks!.floating?.id).toBe("assistant");
  });

  it("refuses to maximise or full-screen a dock on a phone sheet (#124)", () => {
    const jali = make({ size: { width: 390, height: 800 } });
    jali.docks.open("assistant");
    expect(storeOf(jali).model().onePane).toBe(true);
    expect(storeOf(jali).model().docks!.sheet?.id).toBe("assistant");

    expect(jali.actions.toggleZoom("assistant")).toEqual({ ok: false, reason: "not-allowed" });
    expect(jali.actions.toggleFullScreen("assistant")).toEqual({
      ok: false,
      reason: "not-allowed",
    });
    expect(jali.get().view.zoomed).toBeUndefined();
    expect(storeOf(jali).model().docks!.sheet?.id).toBe("assistant");
  });

  it("focusing a dock beside a maximised layout pane (click, F6, focus()) keeps the layout pane maximised (#125)", () => {
    const jali = make({ preset: "two", size: { width: 1200, height: 800 } });
    jali.actions.toggleZoom("w1");
    jali.docks.open("assistant");
    expect(jali.get().view.zoomed).toBe("w1");

    // Click back to w1, then click into assistant (focusPane) -> w1 stays maximised, assistant does not maximise.
    storeOf(jali).actions.focusPane("w1");
    expect(jali.get().view.focused).toBe("w1");
    expect(jali.get().view.zoomed).toBe("w1");

    storeOf(jali).actions.focusPane("assistant");
    expect(jali.get().view.focused).toBe("assistant");
    expect(jali.get().view.zoomed).toBe("w1");

    // Public jali.actions.focus(dockId) and F6 cycle into the dock also keep w1 maximised.
    storeOf(jali).actions.focusPane("w1");
    expect(jali.actions.focus("assistant").ok).toBe(true);
    expect(jali.get().view.focused).toBe("assistant");
    expect(jali.get().view.zoomed).toBe("w1");

    storeOf(jali).actions.focusPane("w1");
    storeOf(jali).actions.focusCycle(1); // w1 -> w2: transfers zoom between layout panes
    expect(jali.get().view.focused).toBe("w2");
    expect(jali.get().view.zoomed).toBe("w2");
    storeOf(jali).actions.focusCycle(1); // w2 -> assistant: focuses dock while keeping w2 maximised
    expect(jali.get().view.focused).toBe("assistant");
    expect(jali.get().view.zoomed).toBe("w2");

    // On a phone, focusing the dock also never transfers zoom from w1 to the dock.
    storeOf(jali).set({ area: { width: 390, height: 640 } });
    storeOf(jali).actions.focusPane("w1");
    storeOf(jali).actions.focusPane("assistant");
    expect(jali.get().view.zoomed).toBe("w1");

    // Back on desktop, switching between two maximised docks still transfers zoom between them.
    storeOf(jali).set({ area: { width: 1200, height: 800 } });
    jali.docks.move("inspector", "left");
    expect(jali.actions.toggleZoom("assistant").ok).toBe(true);
    expect(jali.get().view.zoomed).toBe("assistant");
    expect(jali.actions.focus("inspector").ok).toBe(true);
    expect(jali.get().view.zoomed).toBe("inspector");
  });

  it("preserves a maximised dock across a phone round trip and transfers dock-to-dock zoom on phone (#125)", () => {
    const jali = make({ preset: "two", size: { width: 1200, height: 800 } });
    jali.docks.open("assistant");
    jali.docks.move("inspector", "left");
    expect(jali.actions.toggleZoom("assistant").ok).toBe(true);
    expect(jali.get().view.focused).toBe("assistant");
    expect(jali.get().view.zoomed).toBe("assistant");

    // Narrow to phone: no layout pane is marked focused while a dock holds focus.
    storeOf(jali).set({ area: { width: 390, height: 800 } });
    const phoneModel = storeOf(jali).model();
    expect(phoneModel.onePane).toBe(true);
    expect(jali.model().panes.every((p) => !p.focused)).toBe(true);

    // Widen back to desktop: assistant is still maximised, and no layout pane stole zoom.
    storeOf(jali).set({ area: { width: 1200, height: 800 } });
    expect(jali.get().view.focused).toBe("assistant");
    expect(jali.get().view.zoomed).toBe("assistant");

    // Narrow to phone again, focus another dock (inspector), then widen back: zoom transferred so inspector isn't covered.
    storeOf(jali).set({ area: { width: 390, height: 800 } });
    storeOf(jali).actions.focusPane("inspector");
    expect(jali.get().view.focused).toBe("inspector");
    expect(jali.get().view.zoomed).toBe("inspector");

    storeOf(jali).set({ area: { width: 1200, height: 800 } });
    expect(jali.get().view.zoomed).toBe("inspector");
    expect(storeOf(jali).model().docks!.zoomed).toBe("inspector");
  });

  it("solves docks against pageArea and adds a curated page's declared chrome minimum (Phase 1)", () => {
    const page = definePageEngine({
      id: "review",
      name: "Review",
      itemNoun: "item",
      roles: [
        { id: "overview", label: "Overview", priority: "primary" },
        { id: "details", label: "Details", priority: "supporting" },
      ],
      home: "overview",
      firstItem: 1,
      chrome: { width: 272, height: 100 },
      build: (id: number) =>
        row(
          pane(work({ id }), { id: "overview", role: "overview" }),
          pane(work({ id: id + 10 }), { id: "details", role: "details" }),
        ),
      bind: (id: number) => ({ overview: work({ id }), details: work({ id: id + 10 }) }),
    });

    const jali = createJali({
      panes: [work, assistant, consolePane],
      page,
      features: [
        coreDocks([
          dock("assistant", assistant({}), {
            at: "right",
            places: ["left", "right", "bottom", "float"],
          }),
          dock("console", consolePane({}), {
            at: "bottom",
            places: ["bottom", "float"],
          }),
        ]),
      ],
      storage: memoryStorage(),
      size: { width: 600, height: 600 },
      moveFocus: false,
    });

    // Single mode has 1 work pane (min 300×200) + chrome (272×100) = 572×300 minimum.
    // Whole page is 1000×700: availW = 1000 - 572 = 428 >= 326 -> right dock fits at 320px;
    // availH = 700 - 300 = 400 >= 186 -> bottom dock fits at 180px.
    storeOf(jali).measurePage({ width: 1000, height: 700 });
    storeOf(jali).set({ area: { width: 400, height: 420 } });
    jali.docks.open("assistant");
    jali.docks.open("console");

    const d = storeOf(jali).model().docks!;
    expect(d.slots.find((s) => s.edge === "right")?.size).toBe(320);
    expect(d.slots.find((s) => s.edge === "bottom")?.size).toBe(180);
    // Whole page is 1000px wide (not a phone), even though Panes' own `area.width` is 400 (< 600).
    expect(storeOf(jali).model().onePane).toBe(false);
    // `s.area` keeps its meaning (Panes' element), untouched by `measurePage`.
    expect(storeOf(jali).get().area).toEqual({ width: 400, height: 420 });

    // Narrow whole page to 800×420: availW = 800 - 572 = 228 < 246 -> right dock floats;
    // availH = 420 - 300 = 120 < 146 -> bottom dock floats too!
    storeOf(jali).measurePage({ width: 800, height: 420 });
    expect(jali.docks.get("assistant")).toMatchObject({
      at: "right",
      place: "float",
      floating: true,
    });
    expect(jali.docks.get("console")).toMatchObject({
      at: "bottom",
      place: "float",
      floating: true,
    });

    // Narrow whole page below phone.below (390px): switches to phone sheet.
    storeOf(jali).measurePage({ width: 390, height: 700 });
    expect(storeOf(jali).model().onePane).toBe(true);
    expect(storeOf(jali).model().docks!.sheet?.panes).toEqual(["assistant", "console"]);
  });

  it("uses measured chrome over undeclared chrome, shares contentInset/paneInset with no double inset, and focuses by measured offset", () => {
    const page = definePageEngine({
      id: "review-measured",
      name: "Review",
      itemNoun: "item",
      roles: [
        { id: "overview", label: "Overview", priority: "primary" },
        { id: "details", label: "Details", priority: "supporting" },
      ],
      home: "overview",
      firstItem: 1,
      // No `chrome` declared: Jali measures the rail and wrapped header automatically.
      build: (id: number) =>
        row(
          pane(work({ id }), { id: "overview", role: "overview" }),
          pane(work({ id: id + 10 }), { id: "details", role: "details" }),
        ),
      bind: (id: number) => ({ overview: work({ id }), details: work({ id: id + 10 }) }),
    });

    const jali = createJali({
      panes: [work, assistant, consolePane],
      page,
      features: [
        coreDocks([
          dock("assistant", assistant({}), {
            at: "right",
            places: ["left", "right", "bottom", "float"],
            size: { width: { min: 260, default: 340 } },
          }),
          dock("console", consolePane({}), {
            at: "bottom",
            places: ["bottom", "float"],
            size: { height: { min: 140, default: 200 } },
          }),
        ]),
      ],
      storage: memoryStorage(),
      size: { width: 500, height: 400 },
      moveFocus: false,
    });

    const store = storeOf(jali);
    // Window 1200×760 (pageArea 1188×748, inset 6, gap 6), rail 272px on the left, wrapped header+tabs 300px on top,
    // layout offset inside pageArea: (272 - 6, 300 - 6) = (266, 294).
    store.measurePage(
      { width: 1188, height: 748 },
      { left: 272, right: 0, top: 300, bottom: 0, offset: { x: 266, y: 294 } },
    );
    store.set({ area: { width: 570, height: 242 } });
    jali.docks.open("assistant");
    jali.docks.open("console");

    const d = store.model().docks!;
    // Pass 1 (width): avail = 1188 - (300 + 272) = 616 >= 346 -> assistant stays at 340.
    // Pass 2 (height): avail = 748 - (200 + 300) = 248 >= 206 -> console stays at 200.
    expect(d.slots.find((s) => s.edge === "right")?.size).toBe(340);
    expect(d.slots.find((s) => s.edge === "bottom")?.size).toBe(200);
    // Content box omits `<Panes>`'s redundant inset on docked sides (right/bottom = 0; left/top = 6).
    expect(d.contentInset).toEqual({ left: 0, top: 0, right: 352, bottom: 212 });
    expect(d.paneInset).toEqual({ left: 6, top: 6, right: 0, bottom: 0 });
    expect(jali.docks.get("assistant")?.label).toBe("Assistant");

    // Directional focus uses the measured offset (overview sits at y=300..542 beside right dock, above bottom dock).
    jali.actions.focus("overview");
    store.actions.focusDirection("right");
    expect(jali.get().view.focused).toBe("assistant");
    store.actions.focusDirection("left");
    expect(jali.get().view.focused).toBe("overview");
    store.actions.focusDirection("bottom");
    expect(jali.get().view.focused).toBe("console");
    store.actions.focusDirection("top");
    expect(jali.get().view.focused).toBe("overview");

    // If header wraps taller to 410px (e.g. narrow window), availH = 748 - (200 + 410) = 138 < 146 -> bottom floats!
    store.measurePage(
      { width: 1188, height: 748 },
      { left: 272, right: 0, top: 410, bottom: 0, offset: { x: 266, y: 404 } },
    );
    expect(jali.docks.get("console")).toMatchObject({ place: "float", floating: true });
    expect(store.model().docks!.paneInset).toEqual({ left: 6, top: 6, right: 0, bottom: 6 });

    // Side-dock height probing + bisection (Round 2 Finding 1 & 2):
    // At frameW = 1120 (pageArea 1108×652, overview min height 200 -> maxChromeH = 452), if header height is 400
    // for contentW >= 698 (dock size <= 410) and jumps to 460 for contentW <= 697 (dock size >= 411):
    jali.docks.close("console");
    const stepH = (w: number) => (w >= 698 ? 400 : 460);
    jali.docks.resize("assistant", { width: 480 });
    const probed = store.env.docks!.probeSideHeights(
      store.get(),
      store.env,
      { width: 1108, height: 652 },
      { left: 272, right: 0 },
      stepH,
    );
    store.measurePage(
      { width: 1108, height: 652 },
      { left: 272, right: 0, top: 400, bottom: 0, offset: { x: 266, y: 394 }, sideHeights: probed },
    );
    // Clamps smoothly at the largest fitting size (410), never snapping down to min (260), while keeping stored 480.
    expect(store.model().docks!.slots.find((s) => s.edge === "right")?.size).toBe(410);
    expect(store.get().docks?.byId.assistant?.size).toEqual({ width: 480 });

    // At 1024×700 (pageArea 1012×612, maxChromeH = 412), if even min width (w = 752) wraps to 430 -> floats,
    // and BOTH right and left report fits() === false and announce "floating until there is room"!
    jali.docks.resize("assistant", { width: 340 });
    const tightH = (w: number) => (w >= 900 ? 290 : 430);
    const tightProbed = store.env.docks!.probeSideHeights(
      store.get(),
      store.env,
      { width: 1012, height: 612 },
      { left: 272, right: 0 },
      tightH,
    );
    store.measurePage(
      { width: 1012, height: 612 },
      {
        left: 272,
        right: 0,
        top: 290,
        bottom: 0,
        offset: { x: 266, y: 284 },
        sideHeights: tightProbed,
      },
    );
    expect(jali.docks.get("assistant")).toMatchObject({ place: "float", floating: true });
    expect(store.env.docks!.fits(store.get(), store.env, "assistant", "right")).toBe(false);
    expect(store.env.docks!.fits(store.get(), store.env, "assistant", "left")).toBe(false);
    jali.docks.move("assistant", "left");
    expect(store.get().announcement.text).toMatch(/set to left, floating until there is room/i);

    // Floating by choice also probes min width so the menu marks both side edges accurately.
    jali.docks.move("assistant", "float");
    const floatProbed = store.env.docks!.probeSideHeights(
      store.get(),
      store.env,
      { width: 1012, height: 612 },
      { left: 272, right: 0 },
      tightH,
    );
    store.measurePage(
      { width: 1012, height: 612 },
      {
        left: 272,
        right: 0,
        top: 290,
        bottom: 0,
        offset: { x: 266, y: 284 },
        sideHeights: floatProbed,
      },
    );
    expect(store.env.docks!.fits(store.get(), store.env, "assistant", "right")).toBe(false);
    expect(store.env.docks!.fits(store.get(), store.env, "assistant", "left")).toBe(false);
    jali.docks.move("assistant", "right");

    // Derived `area` on opposite-edge move (Finding 2): moving right -> left -> right updates `area` immediately
    // from `layoutBox` without waiting for a resize.
    store.measurePage(
      { width: 1188, height: 748 },
      { left: 272, right: 0, top: 220, bottom: 0, offset: { x: 266, y: 214 } },
    );
    store.measure({
      area: { width: 570, height: 516 },
      layoutBox: { width: 576, height: 528, spanX: 352, spanY: 0 },
      dir: "ltr",
      hinge: undefined,
    });
    expect(store.get().area).toEqual({ width: 570, height: 516 });
    jali.docks.move("assistant", "left");
    // Left dock sits outside the rail, so paneInset becomes { left: 6, right: 6 } (padX = 12) -> 576 - 12 = 564!
    expect(store.model().docks!.paneInset).toEqual({ left: 6, top: 6, right: 6, bottom: 6 });
    expect(store.get().area.width).toBe(564);
    jali.docks.move("assistant", "right");
    // Back on right: paneInset returns to { left: 6, right: 0 } (padX = 6) -> 576 - 6 = 570!
    expect(store.model().docks!.paneInset).toEqual({ left: 6, top: 6, right: 0, bottom: 6 });
    expect(store.get().area.width).toBe(570);

    // RTL chrome sides: rail sits on the right (`left: 0, right: 272`).
    store.measurePage(
      { width: 1188, height: 748 },
      { left: 0, right: 272, top: 220, bottom: 0, offset: { x: -6, y: 214 } },
    );
    // Right dock sits outside the RTL rail -> pane keeps its 6px right inset from the rail!
    expect(store.model().docks!.paneInset).toEqual({ left: 6, top: 6, right: 6, bottom: 6 });
    jali.docks.move("assistant", "left");
    // Left dock touches `<Panes>` directly in RTL -> pane drops its left inset (0px) for a 6px dock gap!
    expect(store.model().docks!.paneInset).toEqual({ left: 0, top: 6, right: 6, bottom: 6 });
  });

  describe("a curated page's chrome height and the side-dock solve", () => {
    const page = () =>
      definePageEngine({
        id: "review",
        name: "Review",
        itemNoun: "item",
        roles: [{ id: "overview", label: "Overview", priority: "primary" }],
        home: "overview",
        firstItem: 1,
        build: (id: number) => pane(work({ id }), { id: "overview", role: "overview" }),
        bind: (id: number) => ({ overview: work({ id }) }),
      });
    const boot = () => {
      const jali = createJali({
        panes: [work, assistant],
        page: page(),
        features: [
          coreDocks([
            dock("assistant", assistant({}), {
              at: "right",
              places: ["left", "right", "float"],
              size: { width: { default: 340, min: 260, max: 520 } },
            }),
          ]),
        ],
        storage: memoryStorage(),
        size: { width: 1300, height: 760 },
      });
      jali.docks.open("assistant");
      const store = storeOf(jali);
      // 1300 × 760: the page area is 1288 × 672 and the layout needs 200 px, so the chrome may take up to 472 px.
      const area = { width: 1288, height: 672 };
      const measure = (
        heightAt: (contentWidth: number) => number,
        hold?: { cap: Partial<Record<"left" | "right" | "top" | "bottom", number>> },
      ) => {
        const s = store.get();
        const held = hold ? { docks: s.docks!, layout: s.layout, cap: hold.cap } : undefined;
        const sideHeights = store.env.docks!.probeSideHeights(
          s,
          store.env,
          area,
          { left: 272, right: 0 },
          heightAt,
          undefined,
          held?.cap,
        );
        store.measurePage(area, {
          left: 272,
          right: 0,
          top: heightAt(area.width + 12),
          bottom: 0,
          offset: { x: 266, y: heightAt(area.width + 12) },
          sideHeights,
          ...(held ? { hold: held } : {}),
        });
      };
      const shown = () => {
        const r = store.model().docks!;
        return r.floating ? "float" : `${r.slots[0]!.edge} ${r.slots[0]!.size}`;
      };
      return { jali, store, measure, shown };
    };
    // A Header that wraps to 500 px below a 990 px content box: a dock wider than 298 px leaves the panes too little.
    const wraps = (w: number) => (w >= 990 ? 440 : 500);
    const short = () => 380;
    const tall = () => 500;

    it("solves from what is measured now, so a collapse and an expand at one window size dock and shrink every time", () => {
      const { measure, shown } = boot();
      for (let round = 0; round < 3; round++) {
        measure(wraps);
        expect(shown()).toBe("right 298");
        measure(short);
        expect(shown()).toBe("right 340");
      }
      measure(tall);
      expect(shown()).toBe("float");
      measure(short);
      expect(shown()).toBe("right 340");
    });

    it("a hold keeps docks from taking room back, but never from giving it", () => {
      const { measure, shown } = boot();
      measure(wraps);
      expect(shown()).toBe("right 298");
      // The Header got shorter right after the dock gave room: held at 298, though 340 would fit.
      measure(short, { cap: { right: 298 } });
      expect(shown()).toBe("right 298");
      // Held, the Header still grows past what 298 leaves the panes: the dock floats rather than cut them off.
      measure(tall, { cap: { right: 298 } });
      expect(shown()).toBe("float");
      // Held at 0, a floating dock stays floating.
      measure(short, { cap: { right: 0 } });
      expect(shown()).toBe("float");
      // Without a hold, it docks again.
      measure(short);
      expect(shown()).toBe("right 340");
    });

    it("a hold lapses once the docks or the layout change, so the person's own change always solves freely", () => {
      const { jali, store, measure, shown } = boot();
      measure(wraps);
      measure(short, { cap: { right: 298 } });
      expect(shown()).toBe("right 298");
      jali.docks.resize("assistant", { width: 360 });
      expect(shown()).toBe("right 360");
      measure(wraps);
      measure(short, { cap: { right: 298 } });
      expect(shown()).toBe("right 298");
      jali.page.showItem(2);
      expect(store.get().pageChrome?.hold?.layout).not.toBe(store.get().layout);
      expect(shown()).toBe("right 360");
    });

    it("knows the panes' new box in the same commit docks move, from the chrome probed at the width they leave", () => {
      const { jali, store } = boot();
      jali.docks.close("assistant");
      const area = { width: 1288, height: 672 };
      // No dock: the content box is the whole frame (1300 wide), the Header 380 px tall above a 380 px panes' box.
      store.measurePage(area, {
        left: 272,
        right: 0,
        top: 380,
        bottom: 0,
        offset: { x: 266, y: 374 },
        width: 1300,
        sideHeights: { 1300: 380, 948: 420 },
      });
      store.measure({
        area: { width: 1016, height: 368 },
        layoutBox: { width: 1028, height: 380, spanX: 0, spanY: 0 },
        dir: "ltr",
        hinge: undefined,
      });
      expect(store.get().area).toEqual({ width: 1016, height: 368 });
      // The dock opens at 340: the content box is 1300 - (6 + 340 + 6) = 948 wide, where the Header wraps to 420 px.
      // The panes' element hasn't been measured again, yet the area already follows the box docks leave.
      jali.docks.open("assistant");
      const r = store.model().docks!;
      expect(r.slots[0]).toMatchObject({ edge: "right", size: 340 });
      const pad = r.paneInset!;
      expect(store.get().area).toEqual({
        width: 948 - 272 - pad.left - pad.right,
        height: 684 - 420 - pad.top - pad.bottom,
      });
    });

    it("floats a dock that doesn't fit over the panes, below the page's Header and tabs", () => {
      const { store, measure } = boot();
      measure(tall);
      const r = store.model().docks!;
      expect(r.floating?.forced).toBe(true);
      // The panes start 500 px down; the float starts 16 px below that and keeps 140 px.
      expect(r.floating!.rect.y).toBeGreaterThanOrEqual(500);
      expect(r.floating!.rect.height).toBeGreaterThanOrEqual(140);
      expect(r.floating!.rect.y + r.floating!.rect.height).toBeLessThanOrEqual(672);
    });
  });

  it("fitsEdge ignores the declared chrome height floor for side edges so menu and solver agree", () => {
    const page = definePageEngine({
      id: "review",
      name: "Review",
      itemNoun: "item",
      roles: [{ id: "overview", label: "Overview", priority: "primary" }],
      home: "overview",
      firstItem: 1,
      // Declared floor (400) exceeds limit (612 - 200 = 412 -> use 450 > 412), while real header is 220.
      chrome: { width: 272, height: 450 },
      build: (id: number) => pane(work({ id }), { id: "overview", role: "overview" }),
      bind: (id: number) => ({ overview: work({ id }) }),
    });
    const jali = createJali({
      panes: [work, assistant],
      page,
      features: [
        coreDocks([
          dock("assistant", assistant({}), {
            at: "right",
            places: ["left", "right", "float"],
            size: { width: { default: 340, min: 260, max: 520 } },
          }),
        ]),
      ],
      storage: memoryStorage(),
      size: { width: 1440, height: 700 },
    });
    const store = storeOf(jali);
    jali.docks.open("assistant");
    const area = { width: 1428, height: 612 };
    const sideHeights = store.env.docks!.probeSideHeights(
      store.get(),
      store.env,
      area,
      { left: 272, right: 0 },
      () => 220,
    );
    store.measurePage(area, {
      left: 272,
      right: 0,
      top: 220,
      bottom: 0,
      offset: { x: 266, y: 214 },
      sideHeights,
    });
    expect(jali.docks.get("assistant")).toMatchObject({ place: "right", floating: false });
    expect(store.env.docks!.fits(store.get(), store.env, "assistant", "left")).toBe(true);
    jali.docks.move("assistant", "left");
    expect(jali.docks.get("assistant")).toMatchObject({ place: "left", floating: false });
    expect(store.get().announcement.text).toMatch(/moved to left/i);
  });
});

it("keeps full screen through a size-only update", () => {
  const jali = make();
  jali.docks.open("assistant");
  jali.actions.toggleFullScreen("assistant");
  expect(storeOf(jali).get().fullScreen).toBe("assistant");
  jali.docks.resize("assistant", { width: 290 });
  expect(storeOf(jali).get().fullScreen).toBe("assistant");
  jali.destroy();
});
