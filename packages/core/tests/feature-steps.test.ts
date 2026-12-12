import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { can, chooserFeature, storeOf, urlSync, type Feature } from "@jali/core/adapter";

function make(...features: Feature[]) {
  const note = { kind: "note", title: "Note" };
  return storeOf(
    createJali({
      panes: [note],
      layout: row(
        pane({ kind: "note", params: {} }, { id: "a" }),
        pane({ kind: "note", params: {} }, { id: "b" }),
      ),
      features,
      storage: memoryStorage(),
      size: { width: 1600, height: 800 },
      moveFocus: false,
    }),
  );
}

describe("feature steps belong to each instance", () => {
  const unavailable = { ok: false, reason: "unavailable" };
  it("checks for the chooser before opening either kind of dialog", () => {
    const withChooser = make(chooserFeature());
    const bare = make();
    const request = { title: "Pick", items: ["first"], label: String, onChoose: () => {} };
    expect(can(bare, "dialogs.choose", request)).toEqual(unavailable);
    expect(bare.jali.dialogs.choose(request)).toEqual(unavailable);
    expect(can(bare, "openMergeChooser", "a")).toEqual(unavailable);
    expect(bare.actions.openMergeChooser("a")).toEqual(unavailable);
    expect(bare.get().chooser).toBeNull();
    expect(withChooser.actions.openMergeChooser("a").ok).toBe(true);
    expect(withChooser.get().chooser).toEqual({ kind: "merge", source: "a" });
    expect(withChooser.jali.dialogs.choose(request).ok).toBe(true);
    expect(withChooser.get().chooser?.kind).toBe("choose");
  });

  it("only the address feature accepts a link arrival", () => {
    const bare = make();
    const linked = make(urlSync({ location: memoryLocation() }));
    const incoming = linked.get().layout;
    const view = { zoomed: "a" };
    expect(can(bare, "arrive", incoming, view)).toEqual(unavailable);
    expect(bare.actions.arrive(incoming, view)).toEqual(unavailable);
    expect(bare.get().view.zoomed).toBeUndefined();
    expect(linked.actions.arrive(incoming, view).ok).toBe(true);
    expect(linked.get().view.zoomed).toBe("a");
  });
});
