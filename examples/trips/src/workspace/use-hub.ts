/**
 * The hub (hub.ts) for components: the app's moves, the place selected on the map, and the day the map shows, each
 * of the last two re-rendering only when it changes. Reading the model inside a state selector is cheap: Jali
 * caches it per change.
 */
import { useMemo } from "react";
import { useJali, useJaliModel, useJaliState } from "jali-layout/react";
import { useServices } from "../state/services";
import { hubOf, selectedPlace } from "./hub";
import { createMoves, type Moves } from "./moves";
import { isWholeTrip, WHOLE_TRIP } from "../trip/bundled-plan";

/** The app's moves (moves.ts), bound to this workspace and its services. */
export function useMoves(): Moves {
  const jali = useJali();
  const services = useServices();
  return useMemo(() => createMoves(jali, services), [jali, services]);
}

/** The place selected on the map ("the place"), if any. */
export function useSelectedPlace(): string | null {
  const jali = useJali();
  return useJaliState((s) => selectedPlace(s, jali.model()));
}

/**
 * The day the map shows, for "the day's centre": its own day; Day 1 while it shows the whole trip, which has no one
 * centre (or while there is no map).
 */
export function useMapDay(): number {
  const day = useJaliModel((m) => Number(hubOf(m)?.ref.params.day ?? WHOLE_TRIP));
  return isWholeTrip(day) ? 1 : day;
}
