import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { persistLayout, urlSync } from "@jali/core/adapter";

const note = { kind: "note", title: "Note" } as const;
const list = { kind: "list", title: "List" } as const;

describe("persistLayout()", () => {
  it("saves layout changes and restores them in a fresh instance", () => {
    const storage = memoryStorage();
    const first = createJali({
      panes: [note, list],
      layout: row(
        pane({ kind: "note", params: { id: 1 } }, { id: "a" }),
        pane({ kind: "note", params: { id: 2 } }, { id: "b" }),
      ),
      features: [persistLayout()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    const stop = first.start();
    first.actions.close("b");
    stop();
    first.destroy();

    const second = createJali({
      panes: [note, list],
      layout: row(
        pane({ kind: "note", params: { id: 1 } }, { id: "a" }),
        pane({ kind: "note", params: { id: 2 } }, { id: "b" }),
      ),
      features: [persistLayout()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    expect(second.model().panes.map((p) => p.id)).toEqual(["a"]);
  });

  it("remembers each preset's layout across switches and reloads, and resetLayout restores the design", () => {
    const storage = memoryStorage();
    const presets = [
      {
        id: "one",
        label: "One",
        layout: () =>
          row(
            pane({ kind: "note", params: { id: 1 } }, { id: "a" }),
            pane({ kind: "note", params: { id: 2 } }, { id: "b" }),
          ),
      },
      {
        id: "two",
        label: "Two",
        layout: () => pane({ kind: "list", params: {} }, { id: "l" }),
      },
    ];

    const first = createJali({
      panes: [note, list],
      presets,
      features: [persistLayout()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    const stop = first.start();
    first.actions.close("b");
    first.actions.preset("two");
    expect(first.model().panes.map((p) => p.id)).toEqual(["l"]);
    // Switching back to "one" restores the edited arrangement (only "a").
    first.actions.preset("one");
    expect(first.model().panes.map((p) => p.id)).toEqual(["a"]);
    // Switch to "two" before reload so "two" is active in storage.
    first.actions.preset("two");
    stop();
    first.destroy();

    const second = createJali({
      panes: [note, list],
      presets,
      features: [persistLayout()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    const stop2 = second.start();
    expect(second.get().presetId).toBe("two");
    second.actions.preset("one");
    expect(second.model().panes.map((p) => p.id)).toEqual(["a"]);
    // Reset layout restores the original design for "one" and overwrites storage.
    second.actions.resetLayout();
    expect(second.model().panes.map((p) => p.id)).toEqual(["a", "b"]);
    stop2();
    second.destroy();

    const third = createJali({
      panes: [note, list],
      presets,
      features: [persistLayout()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    expect(third.model().panes.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("lets a URL layout win over local persistence regardless of feature order", () => {
    const storage = memoryStorage();
    const location = memoryLocation();
    // Seed both a URL layout (only "b") and a locally persisted layout (only "a").
    const seedUrl = createJali({
      panes: [note],
      layout: pane({ kind: "note", params: { id: 2 } }, { id: "b" }),
      features: [urlSync({ location })],
      storage: memoryStorage(),
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    seedUrl.destroy();

    const seedLocal = createJali({
      panes: [note],
      layout: row(
        pane({ kind: "note", params: { id: 1 } }, { id: "a" }),
        pane({ kind: "note", params: { id: 2 } }, { id: "b" }),
      ),
      features: [persistLayout()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    const stop = seedLocal.start();
    seedLocal.actions.close("b");
    stop();
    seedLocal.destroy();

    for (const features of [
      [urlSync({ location }), persistLayout()],
      [persistLayout(), urlSync({ location })],
    ]) {
      const opened = createJali({
        panes: [note],
        layout: pane({ kind: "note", params: { id: 9 } }, { id: "z" }),
        features,
        storage,
        size: { width: 1200, height: 600 },
        moveFocus: false,
      });
      expect(opened.model().panes.map((p) => p.id)).toEqual(["b"]);
    }
  });

  it("ignores corrupt or outdated layouts in storage and respects custom keys", () => {
    const storage = memoryStorage({
      layout: "{bad json",
      custom: JSON.stringify({
        v: 1,
        layout: {
          version: 1,
          root: { type: "pane", id: "old", ref: { kind: "removed-kind", params: {} } },
        },
      }),
    });

    const a = createJali({
      panes: [note],
      layout: pane({ kind: "note", params: { id: 1 } }, { id: "fresh" }),
      features: [persistLayout()],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    expect(a.model().panes.map((p) => p.id)).toEqual(["fresh"]);

    const b = createJali({
      panes: [note],
      layout: pane({ kind: "note", params: { id: 1 } }, { id: "fresh" }),
      features: [persistLayout({ key: "custom" })],
      storage,
      size: { width: 1200, height: 600 },
      moveFocus: false,
    });
    expect(b.model().panes.map((p) => p.id)).toEqual(["fresh"]);
  });
});
