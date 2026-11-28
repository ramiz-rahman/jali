/** What the room says (state/room-words.ts): panes folded or unfolded by a change of room, and two panes stacking. */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { foldWords, stackWords, storeOf, type JaliStore } from "@jali/core/adapter";

const note = (n: number) => ({ kind: "note", params: { n } });
const make = (stack = false) =>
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
      ...(stack ? { phone: { stack: true } } : {}),
    }),
  );
const at = (store: JaliStore, width: number, height = 800) =>
  store.measure({ area: { width, height }, dir: "ltr", hinge: undefined });

describe("the room's words", () => {
  it("says which panes folded as the room narrowed, and which came back as it widened", () => {
    const store = make();
    const said = store.messages.announcements;
    at(store, 1200);
    const wide = store.model().folded;
    at(store, 800);
    expect(store.model().folded.length).toBeGreaterThan(0);
    expect(foldWords(wide, store.model(), said)).toMatch(/folded into tabs: not enough room$/);
    const narrow = store.model().folded;
    at(store, 1200);
    expect(foldWords(narrow, store.model(), said)).toMatch(/unfolded: room returned$/);
    expect(foldWords(store.model().folded, store.model(), said)).toBeUndefined();
  });

  it("names two stacked panes, and nothing when none are", () => {
    const store = make(true);
    const said = store.messages.announcements;
    at(store, 380, 760);
    expect(stackWords(store.model(), said)).toBeUndefined();
    store.jali.actions.openBeside(store.model().visible[0]!, note(9));
    expect(stackWords(store.model(), said)).toContain("Two panes stacked");
  });
});
