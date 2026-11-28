import { describe, expect, it } from "vite-plus/test";
import { CITY } from "./cities";
import { offerDay, offerLabel, offerOf, offersDay, offerTitle } from "./offer";
import { mustPlace } from "./places";
import { DEFAULT_PLAN } from "./bundled-plan";

const offer = (id: string) => offerOf(DEFAULT_PLAN, mustPlace(id));
const days = (id: string) => {
  const o = offer(id);
  return o.kind === "add" || o.kind === "move" ? o.days.map((d) => d.n) : [];
};

describe("what a place offers the plan", () => {
  it.each([
    // place, kind, title, the days it can go to, the label for Day 2
    ["h-riverside", "stay", "Stay at Riverside Teak House", [], "Add to Day 2"],
    ["h-silom", "stay", "Stay at Silom Lantern Hotel", [], "Add to Day 2"],
    ["golden-mount", "move", "Move Golden Mount to another day…", [1, 2], "Move to Day 2"],
    ["national-museum", "add", "Add Bangkok National Museum to a day…", [1, 2, 3], "Add to Day 2"],
    ["patong", "move", "Move Patong Beach to another day…", [4, 5, 6], "Move to Day 2"],
    [CITY.hkt.airport, "none", "Add Phuket International Airport to a day…", [], "Add to Day 2"],
  ] as const)("%s: %s", (id, kind, title, to, label) => {
    const o = offer(id);
    expect(o.kind).toBe(kind);
    expect(offerTitle(o, mustPlace(id))).toBe(title);
    expect(days(id)).toEqual(to);
    expect(offerLabel(o, 2)).toBe(label);
  });

  it("says whether a stay is the person's hotel already", () => {
    expect(offer("h-riverside")).toEqual({ kind: "stay", yours: true });
    expect(offer("h-silom")).toEqual({ kind: "stay", yours: false });
  });

  it("offers a day only in the place's own city, and never the day it is on", () => {
    expect(offersDay(offer("wat-pho"), 2)).toBe(true);
    expect(offersDay(offer("wat-pho"), 1)).toBe(false);
    expect(offersDay(offer("wat-pho"), 6)).toBe(false);
    expect(offersDay(offer(CITY.hkt.airport), 5)).toBe(false);
  });

  it("picks the day on screen when it can, else a new place's city's first day", () => {
    // Not planned: the day on screen in its city, else the city's first.
    expect(offerDay(offer("national-museum"), 2)?.n).toBe(2);
    expect(offerDay(offer("national-museum"), 6)?.n).toBe(1);
    expect(offerDay(offer("national-museum"))?.n).toBe(1);
    // Planned on Day 1: another day of its city on screen, else none.
    expect(offerDay(offer("wat-pho"), 3)?.n).toBe(3);
    expect(offerDay(offer("wat-pho"), 1)).toBeUndefined();
    expect(offerDay(offer("wat-pho"), 6)).toBeUndefined();
    expect(offerDay(offer("h-silom"), 1)).toBeUndefined();
  });
});
