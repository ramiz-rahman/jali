/**
 * The map is the hub: one place is "the place" at any time, and it is the map's selection.
 *
 * Jali keeps a selection per list pane, and a detail follows one list. Here the map is that list: every place pane
 * follows the map (`linkedTo: "map"`). A day plan or an Explore list reports its own selection as usual (Space,
 * peek) and also hands it to the map with `jali.actions.select`, so the place pane and the map's pins move whichever
 * list the person used. See FINDINGS.md, finding 1.
 *
 * This module and moves.ts are the only ones that know the convention. This one says what the hub is, what it has
 * selected and which panes follow it, read from the model; moves.ts makes the moves that keep them agreeing. Panes
 * read both through use-hub.ts.
 */
import type { JaliModel, JaliState, NodeId, PaneOf } from "jali-layout";
import { dayNumberOf, KIND, placeOf } from "./refs";

const isMap = (p: PaneOf) => p.ref.kind === KIND.map;

/** The map panes in the layout. */
export const mapsOf = (m: JaliModel) => m.panes.filter(isMap);

/** The hub: the first map pane in the layout, if any. */
export const hubOf = (m: JaliModel): PaneOf | undefined => m.panes.find(isMap);

/** The place selected on the hub, if any. */
export function selectedPlace(state: Pick<JaliState, "selection">, m: JaliModel): string | null {
  const hub = hubOf(m);
  return hub ? placeOf(state.selection[hub.id]?.ref) : null;
}

/** The pane of `kind` that follows `source` (shows whatever it selects), if there is one. */
export const followerOf = (m: JaliModel, source: NodeId, kind: string): PaneOf | undefined =>
  m.panes.find((p) => p.linkedTo === source && p.follows && p.ref.kind === kind);

/** The place panes linked to the map `map`: those following it, and those kept (Keep, to compare). */
export function placePanesOf(m: JaliModel, map: NodeId) {
  const linked = m.panes.filter((p) => p.linkedTo === map && p.ref.kind === KIND.place);
  return { following: linked.filter((p) => p.follows), kept: linked.filter((p) => p.kept) };
}

/** The places kept in view (Keep, to compare), other than in pane `except`. */
export const keptPlaces = (m: JaliModel, except?: NodeId): string[] =>
  m.panes
    .filter((p) => p.id !== except && p.kept && p.where === "shown")
    .flatMap((p) => placeOf(p.ref) ?? []);

/** Whether a place pane that follows the map is on screen, saying everything a card on the map would. */
export const placeShownBeside = (m: JaliModel, map: NodeId) =>
  placePanesOf(m, map).following.some((p) => p.where === "shown");

/** Whether the layout has one day pane only (several are open in Days). */
export const onlyDayPane = (m: JaliModel) =>
  m.panes.filter((p) => p.ref.kind === KIND.day).length === 1;

/** The day pane that shows day `n`, if one is open. */
export const dayPaneOf = (m: JaliModel, n: number): PaneOf | undefined =>
  m.panes.find((p) => dayNumberOf(p.ref) === n);

/** The panes that list the days, and so can lead a day plan and a map: the overview and the budget. */
const DAY_LISTS: readonly string[] = [KIND.trip, KIND.budget];

/** The list of days that leads a day pane: the focused one first, else the first in the layout. */
export function dayListOf(m: JaliModel, focused: NodeId | null | undefined): PaneOf | undefined {
  const lists = m.panes.filter((p) => DAY_LISTS.includes(p.ref.kind));
  return (
    lists.find((p) => p.id === focused && followerOf(m, p.id, KIND.day)) ??
    lists.find((p) => followerOf(m, p.id, KIND.day))
  );
}
