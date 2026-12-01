/**
 * Hydrating a server's HTML (state/hydration.ts): what the device kept comes back over the server's state, and what
 * changed while the browser hydrated is kept.
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { flushPaneState } from "../src/boot";
import { createHydration, restored } from "../src/state/hydration";
import type { UiState } from "../src/state/types";

const card = { kind: "card", title: "Card", params: { id: Number }, width: { min: 300 } };
const state = (): UiState =>
  storeOf(
    createJali({
      panes: [card],
      layout: row(pane({ kind: "card", params: { id: 1 } }, { id: "a" })),
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
    }),
  ).get();

describe("what the device kept, once hydrated", () => {
  const server = state();
  const device: UiState = {
    ...server,
    settings: { ...server.settings, boundary: "none" },
    systemDark: true,
    dir: "rtl",
    paneState: { a: { draft: "kept" } },
    paneStateOf: { a: "card:1" },
    layout: { ...server.layout },
    view: { ...server.view, zoomed: "a" },
  };

  it("comes back whole when nothing changed meanwhile", () => {
    const patch = restored(server, server, device);
    expect(patch.settings).toBe(device.settings);
    expect(patch.systemDark).toBe(true);
    expect(patch.dir).toBe("rtl");
    expect(patch.paneState).toBe(device.paneState);
    expect(patch.layout).toBe(device.layout);
    expect(patch.view).toBe(device.view);
  });

  it("keeps what changed while hydrating: a setting, a pane's own write, a layout moved", () => {
    const now: UiState = {
      ...server,
      settings: { ...server.settings, paneCap: 3 },
      paneState: { b: { scroll: 4 } },
      layout: { ...server.layout },
    };
    const patch = restored(now, server, device);
    expect(patch.settings).toBe(now.settings);
    expect(patch.paneState).toEqual({ a: { draft: "kept" }, b: { scroll: 4 } });
    expect("layout" in patch).toBe(false);
    expect("view" in patch).toBe(false);
    // The device's theme and direction are the device's whatever happened.
    expect(patch.systemDark).toBe(true);
  });

  it("holds once per instance, and only with a server state to hold", () => {
    expect(createHydration(() => undefined).begin(device)).toBeNull();
    const h = createHydration(() => () => server);
    expect(h.begin(device)).toBe(server);
    expect(h.kept()).toBe(device);
    expect(h.begin(device)).toBeNull();
    expect(h.end(server)).not.toBeNull();
    expect(h.kept()).toBeNull();
    expect(h.end(server)).toBeNull();
  });
});

describe("what a pane writes while the browser hydrates", () => {
  it("keeps the other keys the device kept for the pane", () => {
    const server = state();
    const device: UiState = { ...server, paneState: { a: { draft: "unsent reply", scroll: 20 } } };
    const now: UiState = { ...server, paneState: { a: { scroll: 0 } } };
    expect(restored(now, server, device).paneState).toEqual({
      a: { draft: "unsent reply", scroll: 0 },
    });
  });

  it("is saved with what the device kept, even before the panes have all hydrated", () => {
    const storage = memoryStorage();
    const make = () =>
      createJali({
        panes: [card],
        layout: row(
          pane({ kind: "card", params: { id: 1 } }, { id: "a" }),
          pane({ kind: "card", params: { id: 2 } }, { id: "b" }),
        ),
        storage,
        size: { width: 1200, height: 800 },
      });
    const before = storeOf(make());
    before.actions.setPaneState("a", "draft", "kept");
    flushPaneState(before);
    const hydrating = storeOf(make());
    hydrating.beginHydration();
    hydrating.actions.setPaneState("b", "draft", "typed while hydrating");
    flushPaneState(hydrating);
    const after = storeOf(make()).get().paneState;
    expect(after.a).toEqual({ draft: "kept" });
    expect(after.b).toEqual({ draft: "typed while hydrating" });
  });
});
