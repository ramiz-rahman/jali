/**
 * What Explore shows: the places that pass its filters, nearest first when there is something to measure from. That
 * is the place selected on the map, or the middle of the day the map shows, as the filters say. The selection comes
 * from the map (and so from a link): a place this trip doesn't have is no anchor, and nor is one in the other city,
 * so a distance never crosses the country.
 */
import { useMemo } from "react";
import { dayCentre, type Point } from "../../trip/nearby";
import { placeById } from "../../trip/places";
import { dayOf, type Plan } from "../../trip/plan";
import { search, type Filters } from "./filters";

function useAnchor(filters: Filters, current: string | null, mapDay: number, plan: Plan) {
  const picked = filters.near === "place" && current ? placeById(current) : undefined;
  const day = filters.near === "day" ? (dayOf(plan, mapDay) ?? plan.days[0]) : undefined;
  const near = picked
    ? { at: picked, label: picked.name }
    : day
      ? { at: dayCentre(plan, day), label: `the middle of Day ${day.n}` }
      : null;
  const anchor = near && near.at.city === filters.city ? near : null;
  // The anchor's point, the same object while it stays where it is: a new object for the same place (the middle of
  // a day, worked out again) searches nothing again.
  const lat = anchor?.at.lat;
  const lng = anchor?.at.lng;
  const at = useMemo<Point | null>(
    () => (lat === undefined || lng === undefined ? null : { lat, lng }),
    [lat, lng],
  );
  return {
    /** What the filters measure from, wherever it is. */
    near,
    /** It, when it is in the city Explore shows. */
    anchor,
    /** Its point, for the search. */
    at,
  };
}

/** The results, worked out again only when the filters, the anchor's point or the selected place change. */
export function useResults(filters: Filters, current: string | null, mapDay: number, plan: Plan) {
  const { near, anchor, at } = useAnchor(filters, current, mapDay, plan);
  // Round the selected place, it is left out: it is what the others are near.
  const exclude = filters.near === "place" ? current : null;
  const rows = useMemo(() => search(filters, at, exclude), [filters, at, exclude]);
  const ids = useMemo(() => rows.map((r) => r.p.id), [rows]);
  return { near, anchor, rows, ids };
}
