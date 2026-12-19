/**
 * Revealing a tab in a projected stack must never move panes or log J009 (#201):
 * 1. `checkTuck` refuses tucking a revealed folded tab or any tab sharing a group with a tucked pane.
 * 2. `resolve`'s tuck-reference pass ignores `overlay.shown` so changing active tabs never alters slot extents,
 *    even for layouts that already carry chained tucks (e.g. from a link).
 */
import { describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type Layout } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import * as layoutOps from "../src/layout/engine";

const note = {
  kind: "note",
  params: { id: Number },
  title: ({ id }: { id: number }) => "Note " + id,
  width: { min: 280 },
};
const ref = (id: number) => ({ kind: "note", params: { id } });

describe("chained tuck reveal stability (#201)", () => {
  it("reproduces the 10-step vanilla.html sequence without moving panes or logging J009", () => {
    const j009: unknown[] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      if (String(args[0] ?? "").includes("J009")) j009.push(args);
      origError(...args);
    };
    const jali = createJali({
      panes: [note],
      layout: row(...[1, 2, 3].map((id) => pane(ref(id), { id: "note-" + id }))),
      inset: 0,
      storage: memoryStorage(),
      size: { width: 1250, height: 420 },
      moveFocus: false,
    });
    const store = storeOf(jali);
    try {
      jali.start();
      // 1–4. Narrow to 700px, maximise Note 1, F6 to Note 3, open Note 4 beside Note 3.
      store.measure({ area: { width: 700, height: 420 }, dir: "ltr", hinge: undefined });
      jali.actions.toggleZoom("note-1");
      store.actions.focusCycle(1);
      expect(jali.actions.openBeside("note-3", ref(4)).ok).toBe(true);

      // 5–6. Widen to 1250px, then open a second Note 2 beside Note 1 (folding the first Note 2).
      store.measure({ area: { width: 1250, height: 420 }, dir: "ltr", hinge: undefined });
      expect(jali.actions.openBeside("note-1", ref(2)).ok).toBe(true);

      // 7. Tuck Note 1 into the second Note 2's group.
      jali.actions.focus("note-1");
      expect(jali.actions.tuck("note-1").ok).toBe(true);

      // 8. Reveal the first Note 2 (already a folded tab in that group).
      jali.actions.focus("note-2");
      const rectsBefore = store
        .model()
        .resolved.panes.filter((b) => !b.hidden)
        .map((b) => b.rect);

      // 9. Attempting to tuck a tab already in the tuck/fold group is refused.
      expect(jali.actions.tuck("note-2")).toMatchObject({ ok: false, reason: "blocked" });

      // 10. Revealing Note 1 keeps every slot rect unchanged and never logs J009.
      jali.actions.focus("note-1");
      const rectsAfter = store
        .model()
        .resolved.panes.filter((b) => !b.hidden)
        .map((b) => b.rect);
      expect(rectsAfter).toEqual(rectsBefore);
      expect(j009).toEqual([]);
    } finally {
      console.error = origError;
      jali.destroy();
    }
  });

  it("refuses tucking a revealed folded tab even when no tuck exists yet", () => {
    const jali = createJali({
      panes: [note],
      layout: row(...[1, 2, 3].map((id) => pane(ref(id), { id: "note-" + id }))),
      inset: 0,
      storage: memoryStorage(),
      size: { width: 700, height: 420 },
      moveFocus: false,
    });
    const store = storeOf(jali);
    jali.start();
    // At 700px, note-2 is folded into note-1's group.
    expect(store.get().layout.overlay?.folds).toContain("note-2");
    expect(layoutOps.canTuck(store.get().layout, "note-2", store.ctx())).toEqual({
      ok: false,
      reason: "hidden",
    });

    // Reveal note-2 so it is shown in that group: still a tab of the group, so tucking it is refused.
    jali.actions.focus("note-2");
    expect(layoutOps.canTuck(store.get().layout, "note-2", store.ctx())).toEqual({
      ok: false,
      reason: "tab",
    });
    jali.destroy();
  });

  it("keeps slot rects invariant across reveal even on a pre-existing chained-tuck layout", () => {
    const j009: unknown[] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      if (String(args[0] ?? "").includes("J009")) j009.push(args);
      origError(...args);
    };
    const chained: Layout = {
      version: 1,
      root: {
        id: "root",
        type: "row",
        size: { weight: 1 },
        children: [
          { id: "note-1", type: "pane", size: { weight: 1 }, ref: ref(1) },
          { id: "pane-2", type: "pane", size: { weight: 1 }, ref: ref(2) },
          { id: "note-2", type: "pane", size: { weight: 1 }, ref: ref(2) },
          { id: "note-3", type: "pane", size: { weight: 1 }, ref: ref(3) },
          { id: "pane-1", type: "pane", size: { weight: 1 }, ref: ref(4) },
        ],
      },
      overlay: {
        tucks: [
          { pane: "note-1", home: "pane-2", seq: 1 },
          { pane: "note-2", home: "note-3", seq: 2 },
        ],
        folds: ["note-2"],
        shown: { "pane-2": "note-2" },
      },
    };
    const jali = createJali({
      panes: [note],
      layout: chained,
      inset: 0,
      storage: memoryStorage(),
      size: { width: 1250, height: 420 },
      moveFocus: false,
    });
    const store = storeOf(jali);
    try {
      jali.start();
      const rectsBefore = store
        .model()
        .resolved.panes.filter((b) => !b.hidden)
        .map((b) => b.rect);
      jali.actions.focus("note-1");
      const rectsAfter = store
        .model()
        .resolved.panes.filter((b) => !b.hidden)
        .map((b) => b.rect);
      expect(rectsAfter).toEqual(rectsBefore);
      expect(j009).toEqual([]);
    } finally {
      console.error = origError;
      jali.destroy();
    }
  });
});
