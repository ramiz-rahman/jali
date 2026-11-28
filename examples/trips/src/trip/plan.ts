/**
 * The plan: a hotel in each city, which stops on which day and in what order, the mode of any leg the person chose,
 * and the budget. It is plain JSON, kept on this device. Every change goes through `PlanStore.change`, which keeps
 * an undo history of whole plans (they are small).
 *
 * Each day belongs to a city and starts and ends at that city's hotel. The transfer day starts at the hotel of the
 * city it leaves (`from`): a ride to the airport, the flight, then its stops in the new city and that city's hotel.
 * Stops are always in the day's city, so no leg but the flight crosses the country.
 *
 * Here: the plan's shape, the queries on it, what a place is to it, and the pure changes, so tests and the optimiser
 * use them without a store. The bundled trip is bundled-plan.ts; a day's route and its times, route.ts. Reading a
 * stored plan back is the store's (state/plan-store.ts).
 */
import type { CityId } from "./cities";
import type { Mode } from "./modes";
import { isPlannableIn, mustPlace, placeById, type Place } from "./places";

export interface Day {
  /** 1 to 7. */
  n: number;
  /** ISO date. */
  date: string;
  title: string;
  /** Where the day's stops are, and where it ends. */
  city: CityId;
  /** On the transfer day, the city it starts in: the day begins with the flight from there. */
  from?: CityId;
  /** Place ids, in visiting order. */
  stops: string[];
}

export interface Plan {
  version: 2;
  /** The trip's name ("Thailand"). */
  name: string;
  /** In US dollars, for the whole trip. */
  budget: number;
  /** Where the person sleeps in each city. */
  hotels: Record<CityId, string>;
  days: Day[];
  /** Modes the person chose, by `legKey`. */
  modes: Record<string, Mode>;
}

export const dayOf = (plan: Plan, n: number): Day | undefined => plan.days.find((d) => d.n === n);

/** The day a place is planned on, if any. */
export const dayWith = (plan: Plan, id: string): Day | undefined =>
  plan.days.find((d) => d.stops.includes(id));

/** The days in a city: the days a place there can go on. */
export const daysIn = (plan: Plan, city: CityId) => plan.days.filter((d) => d.city === city);

/** The day that flies from one city to the other. */
export const transferDay = (plan: Plan): Day | undefined => plan.days.find((d) => d.from);

/** The city's hotel. */
export const hotelOf = (plan: Plan, city: CityId): Place => mustPlace(plan.hotels[city]);

/** Whether `id` is one of the plan's hotels. */
export const isHotel = (plan: Plan, id: string) => Object.values(plan.hotels).includes(id);

/** Every stop planned in a city, in day order. */
export const stopsIn = (plan: Plan, city: CityId): Place[] =>
  daysIn(plan, city).flatMap((d) => d.stops.map(mustPlace));

/** What a place is to the plan: a stop on a day (and which), one of the hotels, or not in it. */
export type Standing =
  | { kind: "stop"; day: Day; index: number }
  | { kind: "hotel" }
  | { kind: "unplanned" };

export function standingOf(plan: Plan, id: string): Standing {
  if (isHotel(plan, id)) return { kind: "hotel" };
  const day = dayWith(plan, id);
  return day ? { kind: "stop", day, index: day.stops.indexOf(id) } : { kind: "unplanned" };
}

// ---------- changes: each returns a new plan ----------

const withDay = (plan: Plan, n: number, fn: (stops: string[]) => string[]): Plan => ({
  ...plan,
  days: plan.days.map((d) => (d.n === n ? { ...d, stops: fn(d.stops) } : d)),
});

/** `stops` with `id` put in at `index`, kept within the list (the end when undefined). */
const insertAt = (stops: readonly string[], id: string, index = stops.length) => {
  const out = stops.slice();
  out.splice(Math.max(0, Math.min(out.length, index)), 0, id);
  return out;
};

/** Move the stop at `from` to `to` within day `n`. */
export function reorder(plan: Plan, n: number, from: number, to: number): Plan {
  return withDay(plan, n, (s) => {
    const id = s[from];
    return id === undefined ? s : insertAt(s.toSpliced(from, 1), id, to);
  });
}

/** Whether `id` may go on day `n`: a sight or a meal in that day's city. */
export function canPlan(plan: Plan, id: string, n: number): boolean {
  const day = dayOf(plan, n);
  return !!day && isPlannableIn(id, day.city);
}

export const removeStop = (plan: Plan, id: string): Plan => ({
  ...plan,
  days: plan.days.map((d) => ({ ...d, stops: d.stops.filter((s) => s !== id) })),
});

/**
 * Move `id` to day `toDay` at `index` (default: the end), from whichever day had it; a place is planned once, so
 * this is also how one is added. Refused across cities.
 */
export function moveStop(plan: Plan, id: string, toDay: number, index?: number): Plan {
  if (!canPlan(plan, id, toDay)) return plan;
  return withDay(removeStop(plan, id), toDay, (s) => insertAt(s, id, index));
}

export const setStops = (plan: Plan, n: number, stops: string[]): Plan =>
  withDay(plan, n, () => stops);

export function setMode(plan: Plan, key: string, mode: Mode | null): Plan {
  const modes = { ...plan.modes };
  if (mode) modes[key] = mode;
  else delete modes[key];
  return { ...plan, modes };
}

/** Stay at `id`: the hotel for its own city. */
export function setHotel(plan: Plan, id: string): Plan {
  const p = placeById(id);
  return p?.category === "stay" ? { ...plan, hotels: { ...plan.hotels, [p.city]: id } } : plan;
}

export const setBudget = (plan: Plan, budget: number): Plan =>
  Number.isFinite(budget) && budget > 0 ? { ...plan, budget: Math.round(budget) } : plan;
