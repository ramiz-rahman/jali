import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { listCommands, type Jali } from "jali-layout";
import { chooserRequest, testJaliOptions } from "jali-layout/testing";
import { createServices } from "./state/services";
import { DEFAULT_PLAN, WHOLE_TRIP } from "./trip/bundled-plan";
import { dayOf } from "./trip/plan";
import { selectedPlace } from "./workspace/hub";
import { createMoves } from "./workspace/moves";
import { dayRef, mapRef, placeRef } from "./workspace/refs";
import { createTripsJali, kinds } from "./create-trips-jali";

/** The app's workspace with nothing shared: a memory address and storage, a fixed size, no DOM focus. */
function testJali({ search = "", width = 1440, height = 900 } = {}) {
  const notes: string[] = [];
  const services = createServices({ persist: false, notify: (t) => notes.push(t) });
  const { options, location } = testJaliOptions({ search, size: { width, height } });
  const jali = createTripsJali(services, options);
  return { jali, location, services, notes, moves: createMoves(jali, services) };
}

/** The place selected on the map, read now. */
const currentPlace = (jali: Jali) => selectedPlace(jali.get(), jali.model());

/** What the chooser was asked (the engine's state: what Jali's chooser dialog renders). */
const chooser = (jali: Jali) => {
  const request = chooserRequest(jali);
  if (!request) throw new Error("the chooser is not asking");
  return request;
};
const choose = (jali: Jali, label: string | RegExp, title: string) => {
  const request = chooser(jali);
  expect(request.title).toBe(title);
  const item = request.items.find((i) =>
    typeof label === "string" ? request.label(i) === label : label.test(request.label(i)),
  );
  if (!item) throw new Error(`no choice ${label}`);
  request.onChoose(item);
};
const run = (jali: Jali, id: string) =>
  listCommands(jali)
    .find((c) => c.id === id)!
    .run();

/** The panes folded for room, in tree order. */
const folded = (jali: Jali) =>
  jali
    .model()
    .panes.filter((p) => p.where === "folded")
    .map((p) => p.id);
const ids = (jali: Jali) => jali.model().panes.map((p) => p.id);
const shows = (jali: Jali, id: string) => jali.model().pane(id)?.ref.params;

describe("the trips workspace", () => {
  afterEach(() => vi.useRealTimers());

  it("opens on Plan: the overview, the map and the day that follow it, and the place that follows the map", () => {
    const { jali } = testJali();
    expect(jali.get().presetId).toBe("plan");
    expect(ids(jali)).toEqual(["overview", "map", "day", "place"]);
    expect(jali.model().pane("map")).toMatchObject({ linkedTo: "overview", follows: true });
    expect(jali.model().pane("day")).toMatchObject({ linkedTo: "overview", follows: true });
    expect(jali.model().pane("place")).toMatchObject({ linkedTo: "map", follows: true });
    expect(folded(jali)).toEqual([]);
  });

  it("gives the map honest widths: it wants the room, and the others fold before it squeezes", () => {
    const mapKind = kinds.find((k) => k.kind === "map")!;
    expect(mapKind.width).toMatchObject({ min: 360, comfortable: 640 });
    for (const k of kinds) expect(k.width?.min, k.kind).toBeGreaterThanOrEqual(260);
    // At 1440 the four Plan panes fit; at 1024 the place folds behind the map it follows.
    expect(folded(testJali({ width: 1024 }).jali)).toEqual(["place"]);
  });

  it("moves the day plan and the map together when the overview selects a day", () => {
    vi.useFakeTimers();
    const { jali } = testJali();
    jali.actions.select("overview", dayRef(3));
    vi.advanceTimersByTime(200);
    expect(shows(jali, "day")).toEqual({ n: 3 });
    // The map is another kind: its `follow` turns a day into { day }.
    expect(shows(jali, "map")).toEqual({ day: 3 });
  });

  it("selects a place everywhere: the list, the map, and the place pane that follows the map", () => {
    vi.useFakeTimers();
    const { moves, jali } = testJali();
    moves.select("wat-pho", { from: "day" });
    expect(jali.get().selection.day?.ref).toEqual(placeRef("wat-pho"));
    expect(currentPlace(jali)).toBe("wat-pho");
    vi.advanceTimersByTime(200);
    expect(shows(jali, "place")).toEqual({ id: "wat-pho" });
  });

  it("clears the place on every map, not only the one asked", () => {
    const { moves, jali } = testJali();
    const second = jali.actions.openBeside("map", mapRef(2)).pane!;
    moves.select("wat-pho", { from: "day" });
    expect(jali.get().selection[second]?.ref).toEqual(placeRef("wat-pho"));
    moves.clear();
    expect(currentPlace(jali)).toBeNull();
    expect(jali.get().selection[second]?.ref).toBeUndefined();
  });

  it("compares two places: keep one, select another, and a second place pane opens beside it", () => {
    vi.useFakeTimers();
    const { moves, jali } = testJali();
    jali.actions.setKept("place", true);
    const opened = moves.select("h-silom");
    expect(opened).toBeTruthy();
    expect(jali.model().pane(opened)).toMatchObject({
      linkedTo: "map",
      follows: true,
      ref: placeRef("h-silom"),
    });
    expect(jali.model().pane("place")).toMatchObject({
      kept: true,
      ref: placeRef("grand-palace"),
    });
    // The next one goes to the following pane; the kept one stays.
    moves.select("h-kata");
    vi.advanceTimersByTime(200);
    expect(shows(jali, opened!)).toEqual({ id: "h-kata" });
    expect(shows(jali, "place")).toEqual({ id: "grand-palace" });
  });

  it("opens Stay already comparing: one hotel kept, the other following the map", () => {
    const { jali } = testJali();
    jali.actions.preset("stay");
    expect(jali.model().pane("place-kept")).toMatchObject({ kept: true, linkedTo: "map" });
    expect(jali.model().pane("place")).toMatchObject({ follows: true, linkedTo: "map" });
    expect(jali.model().pane("explore")?.ref.params).toEqual({ category: "stay" });
  });

  it("lays the whole week in a row that scrolls: no day folds, each at its comfortable width", () => {
    for (const width of [1280, 1440, 3200]) {
      const { jali } = testJali({ width });
      jali.actions.preset("days");
      const m = jali.model();
      expect(folded(jali)).toEqual([]);
      for (const id of ["overview", "day-1", "map"])
        expect(m.pane(id)?.where, `${width} ${id}`).toBe("shown");
      // Every day is on screen or scrolled along the row (the browser test scrolls it), never folded or a tab.
      for (let n = 1; n <= 7; n++) {
        const day = m.pane(`day-${n}`)!;
        expect(["shown", "hidden"], `${width} day-${n}`).toContain(day.where);
        if (day.box) expect(day.box.width).toBeGreaterThanOrEqual(360);
      }
      if (width < 3200) expect(m.pane("day-7")?.where).toBe("hidden");
    }
  });

  it("showing a day out of view focuses its pane, which the week then scrolls to (e2e)", () => {
    const { moves, jali } = testJali({ width: 1440 });
    jali.actions.preset("days");
    expect(jali.model().pane("day-7")?.where).toBe("hidden");
    moves.showDay(7);
    expect(jali.get().view.focused).toBe("day-7");
  });

  it("keeps the layout, the day and the place in the address: a link reopens them", () => {
    vi.useFakeTimers();
    const { moves, jali, location } = testJali();
    jali.actions.select("overview", dayRef(6));
    // The day and the map follow the overview first: a map that moves to another day rests on that day's first place,
    // dropping one chosen on its old day, as a person's next click always comes after.
    vi.advanceTimersByTime(250);
    moves.select("nai-harn", { from: "day" });
    // The follow, then the address: a replace is written at most every 250 ms.
    vi.advanceTimersByTime(250);
    const link = location.search();
    expect(new URLSearchParams(link).get("l")).toBeTruthy();

    const { jali: reader } = testJali({ search: link });
    expect(ids(reader)).toEqual(ids(jali));
    expect(shows(reader, "day")).toEqual({ n: 6 });
    expect(shows(reader, "map")).toEqual({ day: 6 });
    expect(shows(reader, "place")).toEqual({ id: "nai-harn" });
  });

  it("doesn't open a link to a place this trip doesn't have (an old Lisbon link): it opens the layout instead", () => {
    const { location } = testJali();
    const params = new URLSearchParams(location.search());
    const [version, body] = params.get("l")!.split(".");
    const json = Buffer.from(body!, "base64").toString("utf8");
    expect(json).toContain('"grand-palace"');
    const lisbon = Buffer.from(json.replace('"grand-palace"', '"castelo"'), "utf8")
      .toString("base64")
      .replace(/=+$/, "");
    params.set("l", `${version}.${lisbon}`);
    const { jali: reader } = testJali({ search: `?${params}` });
    expect(shows(reader, "place")).toEqual({ id: "grand-palace" });
    expect(reader.get().presetId).toBe("plan");
  });

  it("names its preset in the link", () => {
    const { jali, location } = testJali();
    jali.actions.preset("budget");
    expect(new URLSearchParams(location.search()).get("preset")).toBe("budget");
    const { jali: reader } = testJali({ search: location.search() });
    expect(reader.get().presetId).toBe("budget");
    expect(ids(reader)).toContain("budget");
  });

  it("keeps the shared panes mounted across a preset switch where they are the same object", () => {
    const { jali } = testJali();
    jali.actions.preset("days");
    // The overview is the same pane (same id, same object); the map differs (the whole trip), so it starts afresh.
    expect(jali.model().pane("overview")?.ref.kind).toBe("trip");
    expect(shows(jali, "map")).toEqual({ day: WHOLE_TRIP });
  });

  it("leads the map and the day plan from the budget's days in Budget, opening on Day 7", () => {
    vi.useFakeTimers();
    const { moves, jali } = testJali();
    jali.actions.preset("budget");
    expect(jali.model().pane("overview")).toBeUndefined();
    expect(jali.model().pane("map")).toMatchObject({ linkedTo: "budget", follows: true });
    expect(shows(jali, "day")).toEqual({ n: 7 });
    jali.actions.select("budget", dayRef(5));
    vi.advanceTimersByTime(200);
    expect(shows(jali, "day")).toEqual({ n: 5 });
    expect(shows(jali, "map")).toEqual({ day: 5 });
    // Showing a day there goes through the budget too.
    moves.showDay(2);
    expect(shows(jali, "day")).toEqual({ n: 2 });
  });

  it("lists the app's commands in ⌘K, with their keys", () => {
    const { jali } = testJali();
    const listed = listCommands(jali);
    for (const id of ["trips.go", "trips.add", "trips.optimise", "trips.undo", "trips.reset"])
      expect(
        listed.some((c) => c.id === id),
        id,
      ).toBe(true);
    expect(listed.find((c) => c.id === "trips.go")?.keys).toBe("⌘K ⌘P");
    expect(listed.some((c) => c.title === "Layout: Days")).toBe(true);
  });

  it("goes to a place from ⌘K", () => {
    vi.useFakeTimers();
    const { jali } = testJali();
    run(jali, "trips.go");
    choose(jali, "Big Buddha", "Go to place…");
    vi.advanceTimersByTime(200);
    expect(currentPlace(jali)).toBe("big-buddha");
    expect(shows(jali, "place")).toEqual({ id: "big-buddha" });
  });

  it("adds a place to a day from ⌘K: a place, then a day", () => {
    const { jali, services, notes } = testJali();
    run(jali, "trips.add");
    choose(jali, "Golden Mount", "Add to day…");
    // The Golden Mount is on Day 3 already, so it moves: only the other days in its city are offered.
    expect(chooser(jali).items.map(chooser(jali).label)).toEqual([
      "Day 1: Temples of the old city",
      "Day 2: Chinatown, silk and the park",
    ]);
    choose(jali, /^Day 2/, "Move Golden Mount to…");
    expect(dayOf(services.plan.get(), 2)!.stops.at(-1)).toBe("golden-mount");
    expect(dayOf(services.plan.get(), 3)!.stops).not.toContain("golden-mount");
    expect(notes.at(-1)).toBe("Moved Golden Mount to Day 2");
  });

  it("optimises a day from ⌘K, says what it saved, and undoes it", () => {
    const { jali, services, notes } = testJali();
    run(jali, "trips.optimise");
    choose(jali, /^Day 1/, "Optimise day…");
    expect(dayOf(services.plan.get(), 1)!.stops).not.toEqual(DEFAULT_PLAN.days[0]!.stops);
    expect(notes.at(-1)).toMatch(/^Day 1: \d+ min less travel/);
    run(jali, "trips.undo");
    expect(services.plan.get()).toEqual(DEFAULT_PLAN);
  });

  it("refuses a place on a day in the other city, and says why", () => {
    const { services, notes } = testJali();
    services.changes.addToDay("wat-pho", 6);
    expect(dayOf(services.plan.get(), 6)!.stops).not.toContain("wat-pho");
    expect(notes.at(-1)).toBe("Wat Pho is in Bangkok, and Day 6 is in Phuket");
  });

  it("asks only for hotels, to stay", () => {
    const { jali } = testJali();
    run(jali, "trips.stay");
    const request = chooser(jali);
    expect(request.items.map(request.label)).toContain("Kata Hillside Bungalows");
    expect(request.items.map(request.label)).not.toContain("Grand Palace");
  });

  it("shows a day: the pane that has it, else the overview's following day", () => {
    const { moves, jali } = testJali();
    moves.showDay(2);
    expect(shows(jali, "day")).toEqual({ n: 2 });
    expect(jali.get().view.focused).toBe("day");
    jali.actions.preset("days");
    expect(moves.showDay(7)).toBe("day-7");
  });
});
