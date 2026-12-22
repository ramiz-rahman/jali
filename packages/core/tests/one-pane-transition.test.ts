/**
 * One pane at a time starting and ending is the core's (state/store.ts, settleOnePane): what the adapter measured
 * (`store.measure`) or any other change that crosses the line freezes the arrangement just before, and widening puts
 * it back, in the same batch, said once. The first measurement since a start is only where the instance starts.
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs } from "@jali/core";
import { storeOf, type JaliStore } from "@jali/core/adapter";

const kinds = [{ kind: "note", title: "Note", params: { n: Number }, width: { min: 200 } }];
const note = (n: number) => ({ kind: "note", params: { n } });

function make() {
  const jali = createJali({
    panes: kinds,
    layout: row(
      tabs({ active: "a" }, pane(note(1), { id: "a" }), pane(note(2), { id: "b" })),
      pane(note(3), { id: "c" }),
    ),
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
  });
  return { jali, store: storeOf(jali) };
}
const at = (store: JaliStore, width: number) =>
  store.measure({ area: { width, height: 800 }, dir: "ltr", hinge: undefined });
const shown = (store: JaliStore) =>
  (store.get().layout.root as { children: readonly { active?: string }[] }).children[0]!.active;
const said = (store: JaliStore) => store.get().announcement.text;

describe("one pane at a time", () => {
  it("says nothing on the first measurement, even at phone width", () => {
    const { store } = make();
    at(store, 400);
    expect(store.model().onePane).toBe(true);
    expect(said(store)).toBe("");
  });

  it("puts back the tabs shown just before it began when the room comes back, in one notification", async () => {
    const { jali, store } = make();
    at(store, 1200);
    at(store, 400);
    expect(said(store)).toMatch(/^One pane at a time/);
    // The person chose another tab while one pane showed at a time.
    jali.actions.focus("b");
    expect(shown(store)).toBe("b");
    let heard = 0;
    const off = store.subscribe(() => heard++);
    at(store, 1200);
    off();
    expect(heard).toBe(1);
    expect(shown(store)).toBe("a");
    expect(store.model().onePane).toBe(false);
    expect(said(store)).toMatch(/^Panes side by side again/);
    expect(store.get().wide).toBeNull();
  });

  it("keeps the pane the person is in on screen when the layout changed meanwhile", () => {
    const jali = createJali({
      panes: [{ ...kinds[0]!, width: { min: 280 } }],
      layout: row(...[1, 2, 3].map((n) => pane(note(n), { id: "note-" + n }))),
      storage: memoryStorage(),
      size: { width: 1400, height: 800 },
      moveFocus: false,
    });
    const store = storeOf(jali);
    at(store, 1400);
    at(store, 440);
    // On a phone: one record opened from the list, then another opened from that one.
    jali.actions.openBeside("note-1", note(4));
    jali.actions.openBeside(jali.get().view.focused!, note(5));
    const inside = jali.get().view.focused!;
    expect(jali.model().pane(inside)?.ref.params).toEqual({ n: 5 });
    for (const width of [610, 740, 1400]) {
      at(store, width);
      expect(store.model().onePane).toBe(false);
      expect(jali.get().view.focused).toBe(inside);
      expect(jali.model().pane(inside)?.where, `at ${width}`).toBe("shown");
    }
  });

  it("keeps the pane the person is in on screen when the arrangement before shows neither focus", () => {
    const jali = createJali({
      panes: [{ ...kinds[0]!, width: { min: 280 } }],
      layout: row(
        pane(note(1), { id: "note-1" }),
        tabs(pane(note(2), { id: "note-2" }), pane(note(3), { id: "note-3" })),
        pane(note(4), { id: "note-4" }),
      ),
      storage: memoryStorage(),
      size: { width: 1400, height: 800 },
      moveFocus: false,
    });
    const store = storeOf(jali);
    at(store, 1400);
    at(store, 320);
    jali.actions.focus("note-3");
    // Room for two of the three columns: the first folds, and the tab that was in front before is note-2.
    at(store, 610);
    expect(store.model().onePane).toBe(false);
    expect(jali.get().view.focused).toBe("note-3");
    expect(jali.model().pane("note-3")?.where).toBe("shown");
  });

  it("is settled for any change that crosses the line, not only a measurement", () => {
    const { store } = make();
    at(store, 1200);
    store.set({ area: { width: 400, height: 800 } });
    expect(said(store)).toMatch(/^One pane at a time/);
    expect(store.get().wide).not.toBeNull();
  });

  it("ignores a hidden element (no width), and starts over after a stop", () => {
    const { store } = make();
    const stop = store.start();
    at(store, 1200);
    at(store, 0);
    expect(said(store)).toBe("");
    at(store, 400);
    expect(said(store)).toMatch(/^One pane at a time/);
    stop();
    store.start();
    const seq = store.get().announcement.seq;
    at(store, 1200);
    expect(store.get().announcement.seq).toBe(seq);
  });
});

it("starts on the active tab and reveals retained focus after replacing a layout", () => {
  const stack = (active: string) =>
    tabs({ active }, pane(note(1), { id: "a" }), pane(note(2), { id: "b" }));
  const jali = createJali({
    panes: kinds,
    layout: stack("b"),
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
  });
  const store = storeOf(jali);
  expect(jali.get().view.focused).toBe("b");
  expect(jali.setLayout(stack("a")).ok).toBe(true);
  expect(store.model().visible).toContain(jali.get().view.focused);
  expect(jali.get().view.focused).toBe("b");
  jali.destroy();
});
