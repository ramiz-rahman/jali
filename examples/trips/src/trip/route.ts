/**
 * A day's route as the day lives it: from the hotel (and, on the transfer day, by the airports), through the stops,
 * back to the hotel, each place with the leg that reaches it and when the person is there, and the day's totals.
 */
import { CITY } from "./cities";
import { cents } from "./money";
import { mustPlace, type Place } from "./places";
import { hotelOf, type Day, type Plan } from "./plan";
import { leg, type Leg } from "./travel";

export interface Route {
  /** Every place the day passes, from its first hotel to its last. */
  places: Place[];
  /** The index in `places` of the first stop (after the hotel, or after the flight on the transfer day). */
  first: number;
}

/** A day's route: from the hotel (and, on the transfer day, by the airports), through the stops, to the hotel. */
export function routeOf(plan: Plan, day: Day, stops: readonly string[] = day.stops): Route {
  const start = day.from
    ? [
        hotelOf(plan, day.from),
        mustPlace(CITY[day.from].airport),
        mustPlace(CITY[day.city].airport),
      ]
    : [hotelOf(plan, day.city)];
  return {
    places: [...start, ...stops.map(mustPlace), hotelOf(plan, day.city)],
    first: start.length,
  };
}

/**
 * What a place is to a day's route: where it starts, the transfer day's airports (the one it leaves from, the one it
 * lands at), a stop, or where it ends (back at the hotel, or checking in at the new city's).
 */
export type StepRole = "start" | "airport" | "landing" | "stop" | "back" | "check-in";

/** One place on a day's route, in order: what it is to the day, the leg that reaches it, and when the person is there. */
export interface Step {
  place: Place;
  role: StepRole;
  /** The leg that reaches it; the start has none. */
  legIn?: Leg | undefined;
  /** Reached, in minutes after midnight. */
  arrive: number;
  /** Left: after its visit for a stop; a hotel or an airport keeps no one. */
  leave: number;
}

export interface DayTotals {
  route: Route;
  legs: Leg[];
  /** The route as the day lives it, from 09:00: each place with the leg to it and its times. */
  steps: Step[];
  travelMin: number;
  /** Fares within the city, in dollars (not the flight). */
  transport: number;
  /** The flight's fare, on the transfer day. */
  flight: number;
  /** Time at the stops, in minutes. */
  visitMin: number;
  /** Tickets and meals, in dollars. */
  spend: number;
  /** Back at the hotel. */
  endsAt: number;
}

const DAY_START_MIN = 9 * 60;

/** The role of the place at `k` in a route of `count` places whose stops begin at `first`. */
function roleAt(day: Day, k: number, count: number, first: number): StepRole {
  if (k === 0) return "start";
  if (k === count - 1) return day.from ? "check-in" : "back";
  if (k < first) return k === first - 1 ? "landing" : "airport";
  return "stop";
}

export function dayTotals(plan: Plan, day: Day, stops: readonly string[] = day.stops): DayTotals {
  const route = routeOf(plan, day, stops);
  const { places, first } = route;
  const legs = places.slice(1).map((p, i) => leg(places[i]!, p, plan.modes));
  const sum = <T>(xs: readonly T[], of: (x: T) => number) => xs.reduce((s, x) => s + of(x), 0);
  const visits = stops.map(mustPlace);
  // Each place is reached after the leg to it; a stop then keeps the person for its visit.
  const steps: Step[] = [];
  let at = DAY_START_MIN;
  places.forEach((place, k) => {
    const legIn = legs[k - 1];
    const role = roleAt(day, k, places.length, first);
    const arrive = at + (legIn?.minutes ?? 0);
    at = arrive + (role === "stop" ? place.visitMin : 0);
    steps.push({ place, role, legIn, arrive, leave: at });
  });
  return {
    route,
    legs,
    steps,
    travelMin: sum(legs, (l) => l.minutes),
    transport: cents(sum(legs, (l) => (l.mode === "flight" ? 0 : l.cost))),
    flight: cents(sum(legs, (l) => (l.mode === "flight" ? l.cost : 0))),
    visitMin: sum(visits, (p) => p.visitMin),
    spend: cents(sum(visits, (p) => p.price)),
    endsAt: at,
  };
}
