/**
 * A link opened beside its source when there is no room for it (`createJali({ noRoom })`, 27 Nov 2026). By default it
 * shows: the panes in least use fold to make room, and where even it and its source can't fit, it is the front tab of
 * its source, focused. `"fold"` keeps the earlier way: it folds behind its source, and the person stays there.
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row, type NoRoom } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { definePane } from "./fixtures/kinds";
import { defaultFeatures, urlSync } from "./fixtures/features";

const list = definePane("list", {
  title: "List",
  width: { min: 300 },
  Component: () => null,
});
const note = definePane("note", {
  params: { n: Number },
  title: ({ n }) => `Note ${n}`,
  width: { min: 200 },
  Component: () => null,
});
const record = definePane("record", {
  params: { id: Number },
  title: ({ id }) => `Record ${id}`,
  width: { min: 400 },
  Component: () => null,
});

/** A list with `notes` notes beside it, in a room `width` wide. */
const make = (width: number, notes = 0, noRoom?: NoRoom) =>
  createJali({
    panes: [list, note, record],
    layout: row(
      pane(list(), { id: "l" }),
      ...Array.from({ length: notes }, (_, i) => pane(note({ n: i + 1 }), { id: `n${i + 1}` })),
    ),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width, height: 800 },
    moveFocus: false,
    ...(noRoom ? { noRoom } : {}),
  });
type J = ReturnType<typeof make>;
const where = (jali: J, id: string) => jali.model().pane(id)?.where;
const said = (jali: J) => storeOf(jali).get().announcement.text;

describe("a link with no room for it, by default", () => {
  it("shows: the panes in least use fold to make room, and focus stays on the source", () => {
    // 300 + 200 + 200 + 400 doesn't fit in 1000; without one note it does.
    const jali = make(1000, 2);
    const r = jali.actions.openBeside("l", record({ id: 1 }));
    expect(where(jali, r.pane!)).toBe("shown");
    expect(where(jali, "l")).toBe("shown");
    expect([where(jali, "n1"), where(jali, "n2")].sort()).toEqual(["folded", "shown"]);
    expect(jali.get().view.focused).toBe("l");
    expect(said(jali)).toBe("Record 1 opened beside List");
  });

  it("where even it and its source can't fit, is the front tab of its source, focused", () => {
    const jali = make(650);
    const r = jali.actions.openBeside("l", record({ id: 1 }));
    expect(where(jali, r.pane!)).toBe("shown");
    expect(where(jali, "l")).not.toBe("shown");
    expect(jali.get().view.focused).toBe(r.pane);
    expect(said(jali)).toBe("Record 1 opened as a tab: not enough room beside List");
  });

  it("panes that would give way for nothing stay where they are", () => {
    // Without the note, the list and the record still don't fit in 650: the note keeps its place.
    const jali = make(650, 1);
    const r = jali.actions.openBeside("l", record({ id: 1 }));
    expect(where(jali, r.pane!)).toBe("shown");
    expect(where(jali, "n1")).toBe("shown");
    expect(jali.get().view.focused).toBe(r.pane);
  });

  it("a link that replaces an earlier one brings it to the front", () => {
    const jali = make(650);
    const first = jali.actions.openBeside("l", record({ id: 1 }), { noRoom: "fold" }).pane!;
    expect(where(jali, first)).not.toBe("shown");
    const again = jali.actions.openBeside("l", record({ id: 2 }));
    expect(again.pane).toBe(first);
    expect(where(jali, first)).toBe("shown");
    expect(jali.get().view.focused).toBe(first);
  });

  it("on a phone, is the pane shown", () => {
    const jali = make(380);
    expect(storeOf(jali).model().onePane).toBe(true);
    const r = jali.actions.openBeside("l", record({ id: 1 }));
    expect(jali.get().view.focused).toBe(r.pane);
  });

  it("closed, the panes that made room come back", () => {
    const jali = make(1000, 2);
    const r = jali.actions.openBeside("l", record({ id: 1 }));
    jali.actions.close(r.pane);
    expect([where(jali, "l"), where(jali, "n1"), where(jali, "n2")]).toEqual([
      "shown",
      "shown",
      "shown",
    ]);
  });
});

describe('noRoom: "fold"', () => {
  it("folds the link behind its source at once; the other panes stay and focus stays", () => {
    const jali = make(1000, 2, "fold");
    const r = jali.actions.openBeside("l", record({ id: 1 }));
    expect(where(jali, r.pane!)).toBe("folded");
    expect([where(jali, "l"), where(jali, "n1"), where(jali, "n2")]).toEqual([
      "shown",
      "shown",
      "shown",
    ]);
    expect(jali.get().view.focused).toBe("l");
    expect(said(jali)).toBe("Record 1 opened as a tab: not enough room beside List");
  });

  it("on a phone, leaves the person on the source", () => {
    const jali = make(380, 0, "fold");
    jali.actions.openBeside("l", record({ id: 1 }));
    expect(jali.get().view.focused).toBe("l");
  });

  it("one link can ask for it, and one link can ask to show", () => {
    const shows = make(1000, 2);
    const folded = shows.actions.openBeside("l", record({ id: 1 }), { noRoom: "fold" });
    expect(where(shows, folded.pane!)).toBe("folded");
    const folds = make(1000, 2, "fold");
    const shown = folds.actions.openBeside("l", record({ id: 1 }), { noRoom: "show" });
    expect(where(folds, shown.pane!)).toBe("shown");
  });
});
