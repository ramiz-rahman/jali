/**
 * What the room says, as the store measures it (state/room-words.ts): panes folded into tabs or unfolded when the room
 * changes, and two panes stacking, once per pair. Never for the first measurement since a start.
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf, type JaliStore } from "@jali/core/adapter";

const note = (n: number) => ({ kind: "note", params: { n } });
const make = (options: { stack?: boolean } = {}) =>
  storeOf(
    createJali({
      panes: [
        { kind: "note", title: ({ n }) => `Note ${n}`, params: { n: Number }, width: { min: 360 } },
      ],
      layout: row(
        pane(note(1), { id: "a" }),
        pane(note(2), { id: "b" }),
        pane(note(3), { id: "c" }),
      ),
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
      ...(options.stack ? { phone: { stack: true } } : {}),
    }),
  );
const at = (store: JaliStore, width: number, height = 800) =>
  store.measure({ area: { width, height }, dir: "ltr", hinge: undefined });
const said = (store: JaliStore) => store.get().announcement.text;

describe("the room's words", () => {
  it("says which panes folded when the room narrows, and which came back when it widens", () => {
    const store = make();
    at(store, 1200);
    expect(said(store)).toBe("");
    at(store, 800);
    expect(store.model().folded.length).toBeGreaterThan(0);
    expect(said(store)).toMatch(/folded into tabs: not enough room$/);
    at(store, 1200);
    expect(said(store)).toMatch(/unfolded: room returned$/);
  });

  it("says nothing on the first measurement, even where panes fold", () => {
    const store = make();
    at(store, 800);
    expect(said(store)).toBe("");
  });

  it("says once when two panes stack on a phone, naming them", () => {
    const store = make({ stack: true });
    at(store, 380, 760);
    store.jali.actions.openBeside(store.model().visible[0]!, note(9));
    expect(store.model().stacked).toBeTruthy();
    expect(said(store)).toContain("Two panes stacked");
    const seq = store.get().announcement.seq;
    at(store, 380, 761);
    expect(store.get().announcement.seq).toBe(seq);
  });
});
