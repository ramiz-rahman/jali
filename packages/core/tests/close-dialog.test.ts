/** `closeDialog`: the one close an adapter asks for, by the dialog's name, whichever is on top. */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, row } from "@jali/core";
import {
  chooserFeature,
  paletteFeature,
  settingsFeature,
  storeOf,
  topDialog,
} from "@jali/core/adapter";

const make = () =>
  storeOf(
    createJali({
      panes: [{ kind: "note", title: "Note" }],
      layout: row({ kind: "note", params: {} }),
      features: [paletteFeature(), settingsFeature(), chooserFeature()],
      storage: memoryStorage(),
    }),
  );

describe("closeDialog", () => {
  it("closes Settings, then ⌘K beneath it comes back on top and closes too", () => {
    const store = make();
    store.run("dialogs.openSettings");
    store.run("dialogs.openPalette");
    expect(topDialog(store.get())).toBe("palette");
    store.run("closeDialog", "palette");
    expect(topDialog(store.get())).toBe("settings");
    store.run("closeDialog", "settings");
    expect(topDialog(store.get())).toBeNull();
  });

  it("closes the chooser", () => {
    const store = make();
    store.jali.dialogs.choose({
      title: "Pick",
      items: ["a", "b"],
      label: (x) => x,
      onChoose: () => {},
    });
    expect(topDialog(store.get())).toBe("chooser");
    store.run("closeDialog", "chooser");
    expect(store.get().chooser).toBeNull();
  });

  it("does nothing for a dialog that isn't open", () => {
    const store = make();
    const before = store.get();
    store.run("closeDialog", "confirm");
    expect(store.get()).toBe(before);
  });
});
