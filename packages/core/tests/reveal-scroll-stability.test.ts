/**
 * Revealing a folded follower when a scrollable row is in the same automatic stack (#106):
 * - `shown` keeps each pane in at most one home (never the old home and the new home at once);
 * - switching the shown tab of an automatic stack between a scrollable row and another tab never trips J009
 *   ("reveal never moves anything"), because both occupy the same slot rect on screen.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, tabs, type Layout } from "@jali/core";
import { layout as layoutOps, storeOf, toLayout } from "@jali/core/adapter";

const day = { kind: "day", title: "Day", params: { n: Number }, min: { width: 260, height: 180 } };
const map = {
  kind: "map",
  title: "Map",
  params: { day: Number },
  min: { width: 260, height: 180 },
};
const place = {
  kind: "place",
  title: "Place",
  params: { id: String },
  min: { width: 260, height: 180 },
};
const trip = { kind: "trip", title: "Trip", min: { width: 240, height: 180 } };
const launcher = { kind: "launcher", title: "New pane", min: { width: 240, height: 180 } };

/** The arrangement from #106: a scrollable week row, map, day-6, a place following the map, a launcher and overview,
 *  with pane-2 previously shown in day-6's slot before narrowing to phone width. */
function tripsLayout(): Layout {
  const base = toLayout(
    row(
      { id: "row" },
      row(
        { id: "week", scroll: "x" },
        pane({ kind: "day", params: { n: 1 } }, { id: "day-1" }),
        pane({ kind: "day", params: { n: 2 } }, { id: "day-2" }),
        pane({ kind: "day", params: { n: 3 } }, { id: "day-3" }),
        pane({ kind: "day", params: { n: 4 } }, { id: "day-4" }),
        pane({ kind: "day", params: { n: 5 } }, { id: "day-5" }),
        pane({ kind: "day", params: { n: 7 } }, { id: "day-7" }),
      ),
      pane({ kind: "map", params: { day: 5 } }, { id: "map", px: 380 }),
      pane({ kind: "day", params: { n: 6 } }, { id: "day-6" }),
      pane(
        { kind: "place", params: { id: "promthep" } },
        { id: "pane-2", linkedTo: "map", follows: true },
      ),
      pane({ kind: "launcher", params: {} }, { id: "pane-1" }),
      pane({ kind: "trip", params: {} }, { id: "overview", px: 280 }),
    ),
  );
  return {
    ...base,
    overlay: {
      tucks: [],
      folds: ["map", "pane-1", "overview", "@auto:pane-2"],
      shown: { "day-6": "pane-2" },
    },
  };
}

describe("revealing a folded pane across homes and scrollable rows (#106)", () => {
  it("keeps each pane in at most one home in overlay.shown and never fires J009", () => {
    const errors: string[] = [];
    const errSpy = vi.spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args.map(String).join(" "));
    });
    try {
      const jali = createJali({
        panes: [day, map, place, trip, launcher],
        layout: tripsLayout(),
        storage: memoryStorage(),
        phone: { stack: true },
        size: { width: 390, height: 900 },
        moveFocus: false,
      });

      const store = storeOf(jali);
      const res = store.actions.reveal("pane-2");
      expect(res.ok).toBe(true);

      const shown = jali.getLayout().overlay?.shown ?? {};
      const homesShowingPane2 = Object.entries(shown)
        .filter(([, p]) => p === "pane-2")
        .map(([h]) => h);
      expect(homesShowingPane2).toHaveLength(1);
      expect(errors.filter((e) => e.includes("J009"))).toEqual([]);
    } finally {
      errSpy.mockRestore();
    }
  });

  it("removes the old shown entry when setActiveTab moves a pane to a different projected home", () => {
    const kind = (k: string, minWidth: number, minHeight = 180) => ({
      kind: k,
      title: () => k,
      minWidth,
      minHeight,
    });
    const ctx = {
      fit: {
        width: 390,
        height: 900,
        gap: 6,
        kinds: {
          day: kind("day", 260),
          map: kind("map", 260),
          place: kind("place", 260),
          trip: kind("trip", 240),
          launcher: kind("launcher", 240),
        },
      },
      paneCap: 8,
    };
    const fitted = layoutOps.refit(tripsLayout(), { focusHistory: [] }, ctx);
    const next = layoutOps.reveal(fitted, "pane-2", ctx);
    const shown = next.overlay?.shown ?? {};
    expect(Object.values(shown).filter((p) => p === "pane-2")).toHaveLength(1);
  });
});

describe("showing a hidden pane while another is maximised", () => {
  const kind = (name: string, [width, height]: readonly [number, number]) => ({
    kind: name,
    title: () => name,
    params: {},
    width: { min: width },
    height: { min: height },
  });

  // The maximised slot is the whole room, whatever the pane in it needs at least.
  it.each([
    ["a phone, a wider pane", { width: 390, height: 640 }, [300, 200], [420, 200]],
    ["a phone, a narrower pane", { width: 390, height: 640 }, [420, 200], [300, 200]],
    ["a short window, a taller pane", { width: 1440, height: 500 }, [300, 200], [300, 600]],
  ] as const)("never fires J009: %s", (_, size, one, two) => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const jali = createJali({
        panes: [kind("one", one), kind("two", two)],
        layout: tabs(
          pane({ kind: "one", params: {} }, { id: "one" }),
          pane({ kind: "two", params: {} }, { id: "two" }),
        ),
        storage: memoryStorage(),
        size,
        moveFocus: false,
      });
      const { actions } = storeOf(jali);
      actions.toggleZoom("one");
      expect(jali.get().view.zoomed).toBe("one");
      const { reshapes } = storeOf(jali).get();

      expect(actions.reveal("two").ok).toBe(true);
      expect(jali.get().view.zoomed).toBe("two");
      expect(jali.model().pane("two")?.where).toBe("shown");
      expect(storeOf(jali).get().reshapes).toBe(reshapes);
      expect(errSpy).not.toHaveBeenCalled();
    } finally {
      errSpy.mockRestore();
    }
  });
});
