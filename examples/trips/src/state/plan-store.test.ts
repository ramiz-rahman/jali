import { afterEach, describe, expect, it } from "vite-plus/test";
import { DEFAULT_PLAN } from "../trip/bundled-plan";
import { moveStop, setHotel } from "../trip/plan";
import { dayTotals } from "../trip/route";
import { createPlanStore, readPlan } from "./plan-store";

describe("keeping the plan on this device", () => {
  afterEach(() => localStorage.clear());
  const moved = moveStop(DEFAULT_PLAN, "wat-pho", 2);

  it("keeps each change under trips:plan with its version, and reads it back", () => {
    createPlanStore().change("Moved Wat Pho", () => moved);
    expect(JSON.parse(localStorage.getItem("trips:plan")!)).toEqual({ v: 2, data: moved });
    expect(createPlanStore().get()).toEqual(moved);
  });

  it("reads a plan kept under the old key, trips:plan:v2, while nothing is kept under the new one", () => {
    localStorage.setItem("trips:plan:v2", JSON.stringify(moved));
    expect(createPlanStore().get()).toEqual(moved);
    // Once the plan is kept under the new key, that is the one read.
    localStorage.setItem("trips:plan", JSON.stringify({ v: 2, data: DEFAULT_PLAN }));
    expect(createPlanStore().get()).toEqual(DEFAULT_PLAN);
  });

  it("gives the bundled plan for the Lisbon trip, kept under trips:plan before versions were kept", () => {
    localStorage.setItem("trips:plan", JSON.stringify({ version: 1, city: "Lisbon", days: [] }));
    expect(createPlanStore().get()).toBe(DEFAULT_PLAN);
  });

  it("reads the plan under trips:plan:v2 when the Lisbon trip is still kept under trips:plan", () => {
    localStorage.setItem("trips:plan", JSON.stringify({ version: 1, city: "Lisbon", days: [] }));
    localStorage.setItem("trips:plan:v2", JSON.stringify(moved));
    expect(createPlanStore().get()).toEqual(moved);
  });
});

describe("the plan's store", () => {
  it("undoes changes, newest first", () => {
    const store = createPlanStore(false);
    store.change("Moved the Golden Mount to Day 2", (p) => moveStop(p, "golden-mount", 2));
    store.change("Stay at Silom Lantern Hotel", (p) => setHotel(p, "h-silom"));
    expect(store.undoLabel()).toBe("Stay at Silom Lantern Hotel");
    expect(store.undo()).toBe("Stay at Silom Lantern Hotel");
    expect(store.get().hotels.bkk).toBe(DEFAULT_PLAN.hotels.bkk);
    expect(store.undo()).toBe("Moved the Golden Mount to Day 2");
    expect(store.get()).toEqual(DEFAULT_PLAN);
    expect(store.undo()).toBeNull();
  });

  it("records no step for a change that changes nothing", () => {
    const store = createPlanStore(false);
    store.change("Nothing", (p) => p);
    store.change("Same hotel", (p) => setHotel(p, p.hotels.bkk));
    expect(store.undoLabel()).toBeNull();
  });

  it("reads back only a plan it understands: an old Lisbon plan gives the bundled trip", () => {
    expect(readPlan(null)).toBe(DEFAULT_PLAN);
    const lisbon = {
      version: 1,
      city: "Lisbon",
      budget: 950,
      hotel: "h-ribeira",
      days: [],
      modes: {},
    };
    expect(readPlan(lisbon)).toBe(DEFAULT_PLAN);
    expect(readPlan({ ...DEFAULT_PLAN, hotels: { bkk: "h-kata", hkt: "h-kata" } })).toBe(
      DEFAULT_PLAN,
    );
    const changed = moveStop(DEFAULT_PLAN, "wat-pho", 2);
    expect(readPlan(JSON.parse(JSON.stringify(changed)))).toEqual(changed);
  });

  it("gives the bundled plan for a damaged one, and never throws", () => {
    const days = (fn: (d: unknown, i: number) => unknown) => ({
      ...DEFAULT_PLAN,
      days: DEFAULT_PLAN.days.map(fn),
    });
    const hostile: unknown[] = [
      undefined,
      0,
      "plan",
      [],
      { ...DEFAULT_PLAN, modes: null },
      { ...DEFAULT_PLAN, modes: [] },
      { ...DEFAULT_PLAN, hotels: null },
      { ...DEFAULT_PLAN, hotels: { bkk: 7, hkt: {} } },
      { ...DEFAULT_PLAN, hotels: { bkk: "wat-pho", hkt: "h-kata" } },
      { ...DEFAULT_PLAN, budget: "1150" },
      { ...DEFAULT_PLAN, budget: -5 },
      { ...DEFAULT_PLAN, budget: null },
      { ...DEFAULT_PLAN, days: null },
      { ...DEFAULT_PLAN, days: {} },
      { ...DEFAULT_PLAN, days: DEFAULT_PLAN.days.slice(1) },
      days(() => null),
      days((d) => ({ ...(d as object), stops: null })),
      days((d) => ({ ...(d as object), stops: [42] })),
      days((d) => ({ ...(d as object), stops: ["nowhere"] })),
      // A stop planned twice, and a stop on a day in the other city.
      days((d, i) => (i === 1 ? { ...(d as object), stops: ["wat-arun"] } : d)),
      days((d, i) => (i === 0 ? { ...(d as object), stops: ["patong"] } : d)),
    ];
    for (const raw of hostile) expect(readPlan(raw)).toBe(DEFAULT_PLAN);
  });

  it("keeps what the person planned, and the trip's own days, whatever else was stored", () => {
    const read = readPlan({
      ...DEFAULT_PLAN,
      name: 42,
      budget: 990.4,
      days: DEFAULT_PLAN.days.map((d) => ({ ...d, n: "x", title: null, city: "lisbon" })),
      modes: { "wat-arun|wat-pho": "taxi", "a|b": "teleport", "c|d": null },
    });
    expect(read.name).toBe(DEFAULT_PLAN.name);
    expect(read.budget).toBe(990);
    expect(read.days).toEqual(DEFAULT_PLAN.days);
    expect(read.modes).toEqual({ "wat-arun|wat-pho": "taxi" });
    // Every day's totals can be worked out from it.
    for (const d of read.days) expect(() => dayTotals(read, d)).not.toThrow();
  });
});
