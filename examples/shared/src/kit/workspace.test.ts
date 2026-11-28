/** The examples' workspace moves (workspace.ts), on Jali in memory. */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type Jali } from "jali-layout";
import { followerOf, openFollowing, show } from "./workspace";

const kinds = [
  { kind: "list", title: "List", width: { min: 260 } },
  { kind: "item", title: "Item", params: { id: Number }, width: { min: 320 } },
  { kind: "note", title: "Note", params: { id: Number }, width: { min: 320 } },
];
const item = (id: number) => ({ kind: "item", params: { id } });
const note = (id: number) => ({ kind: "note", params: { id } });

const open = (layout = row(pane({ kind: "list", params: {} }, { id: "list" }))): Jali =>
  createJali({
    panes: kinds,
    layout,
    storage: memoryStorage(),
    size: { width: 1800, height: 800 },
    moveFocus: false,
  });
const kindsOnScreen = (jali: Jali) => jali.model().panes.map((p) => p.ref.kind);

describe("followerOf", () => {
  it("finds the pane following a list, of a kind when one is named", () => {
    const jali = open(
      row(
        pane({ kind: "list", params: {} }, { id: "list" }),
        pane(item(1), { id: "detail", linkedTo: "list", follows: true }),
        pane(note(1), { id: "kept", linkedTo: "list" }),
      ),
    );
    expect(followerOf(jali, "list")?.id).toBe("detail");
    expect(followerOf(jali, "list", "item")?.id).toBe("detail");
    // Linked but kept: it no longer follows.
    expect(followerOf(jali, "list", "note")).toBeUndefined();
    expect(followerOf(jali, "detail")).toBeUndefined();
  });
});

describe("openFollowing", () => {
  it("opens a detail beside the list, which follows it when it opens the list's selection", () => {
    const jali = open();
    jali.actions.select("list", item(1));
    const id = openFollowing(jali, "list", item(1))!;
    const opened = jali.model().pane(id)!;
    expect(opened.ref).toEqual(item(1));
    expect(opened.linkedTo).toBe("list");
    expect(followerOf(jali, "list", "item")?.id).toBe(id);
  });

  it("gives the follower it already has, rather than a second one", () => {
    const jali = open();
    jali.actions.select("list", item(1));
    const first = openFollowing(jali, "list", item(1));
    const again = openFollowing(jali, "list", item(2));
    expect(again).toBe(first);
    expect(kindsOnScreen(jali)).toEqual(["list", "item"]);
  });
});

describe("show", () => {
  it("focuses the pane that already shows the object", () => {
    const jali = open(
      row(pane({ kind: "list", params: {} }, { id: "list" }), pane(item(1), { id: "one" })),
    );
    expect(show(jali, item(1))).toBe("one");
    expect(jali.get().view.focused).toBe("one");
    expect(kindsOnScreen(jali)).toEqual(["list", "item"]);
  });

  it("opens it as a tab of a shown pane of its kind", () => {
    const jali = open(
      row(pane({ kind: "list", params: {} }, { id: "list" }), pane(item(1), { id: "one" })),
    );
    const id = show(jali, item(2))!;
    expect(jali.model().pane(id)?.ref).toEqual(item(2));
    // A tab of the item pane: the layout keeps its two slots.
    expect(jali.model().panes.filter((p) => p.where === "shown")).toHaveLength(2);
  });

  it("opens it as a tab of `tabWith` when no pane of its kind is shown", () => {
    const jali = open(
      row(pane({ kind: "list", params: {} }, { id: "list" }), pane(item(1), { id: "one" })),
    );
    const id = show(jali, note(1), { tabWith: "one" })!;
    expect(jali.model().pane(id)?.ref).toEqual(note(1));
    expect(jali.model().panes.filter((p) => p.where === "shown")).toHaveLength(2);
  });

  it("else opens it beside `from`, focused", () => {
    const jali = open();
    const id = show(jali, note(1), { from: "list" })!;
    expect(jali.model().pane(id)?.ref).toEqual(note(1));
    expect(jali.get().view.focused).toBe(id);
    expect(kindsOnScreen(jali)).toEqual(["list", "note"]);
  });
});
