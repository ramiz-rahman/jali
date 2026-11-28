/** How offering a place to the plan (`moves.offer`, moves.ts) is said on a command and a button. */
import type { Place } from "../trip/places";
import { dayWith, type Plan, type Standing } from "../trip/plan";

/** What offering a place does, as a command says it: "Stay at …", "Add … to a day…", "Move … to another day…". */
export function offerTitle(plan: Plan, p: Place): string {
  if (p.category === "stay") return `Stay at ${p.name}`;
  return dayWith(plan, p.id) ? `Move ${p.name} to another day…` : `Add ${p.name} to a day…`;
}

/** A button that puts a place on day `n`: "Move to Day 2" for a planned stop, "Add to Day 2" otherwise. */
export const offerLabel = (standing: Standing, n: number) =>
  `${standing.kind === "stop" ? "Move" : "Add"} to Day ${n}`;
