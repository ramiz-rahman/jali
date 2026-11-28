/**
 * What a place can do to the plan, and how that is said: the one rule every button, key and command reads. A hotel
 * is offered to stay at (already the person's, or not); a sight or a meal is added to a day in its own city, or,
 * when it is planned already, moved to another of them; an airport is the flight's, and offers nothing.
 */
import { isPlannable, type Place } from "./places";
import { dayWith, daysIn, isHotel, type Day, type Plan } from "./plan";

export type Offer =
  | { kind: "stay"; yours: boolean }
  /** `on`: the day it is on now (a move); `days`: the days it can go to, in its city, other than `on`. */
  | { kind: "add" | "move"; on: Day | undefined; days: Day[] }
  | { kind: "none" };

export function offerOf(plan: Plan, p: Place): Offer {
  if (p.category === "stay") return { kind: "stay", yours: isHotel(plan, p.id) };
  if (!isPlannable(p)) return { kind: "none" };
  const on = dayWith(plan, p.id);
  const days = daysIn(plan, p.city).filter((d) => d !== on);
  return { kind: on ? "move" : "add", on, days };
}

/** Whether the offer can put the place on day `n`. */
export const offersDay = (o: Offer, n: number) =>
  (o.kind === "add" || o.kind === "move") && o.days.some((d) => d.n === n);

/**
 * The one day to offer at a glance: `preferred` (the day on screen) when the place can go there; else, for a place
 * not planned yet, its city's first day. A planned place, on the day on screen or on no day there, has none.
 */
export function offerDay(o: Offer, preferred?: number): Day | undefined {
  if (o.kind !== "add" && o.kind !== "move") return undefined;
  const shown = o.days.find((d) => d.n === preferred);
  if (shown || o.on) return shown;
  return o.days[0];
}

/** What offering a place does, as a command says it: "Stay at …", "Add … to a day…", "Move … to another day…". */
export function offerTitle(o: Offer, p: Place): string {
  if (o.kind === "stay") return `Stay at ${p.name}`;
  return o.kind === "move" ? `Move ${p.name} to another day…` : `Add ${p.name} to a day…`;
}

/** A button that puts a place on day `n`: "Move to Day 2" for a planned stop, "Add to Day 2" otherwise. */
export const offerLabel = (o: Offer, n: number) =>
  `${o.kind === "move" ? "Move" : "Add"} to Day ${n}`;
