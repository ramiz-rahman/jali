/** The place selected elsewhere, offered for this day when it can go there (trip/offer.ts): in the day's city, not on it. */
import { usePlan, useServices } from "../../state/services";
import { placeById } from "../../trip/places";
import { offerLabel, offerOf, offersDay } from "../../trip/offer";
import type { Day } from "../../trip/plan";

export function AddCurrent({ id, day }: { id: string; day: Day }) {
  const { changes } = useServices();
  const plan = usePlan();
  const p = placeById(id);
  const offer = p ? offerOf(plan, p) : undefined;
  // A sight or a meal that can go on this day: in its city, and not on it already.
  if (!p || (offer?.kind !== "add" && offer?.kind !== "move") || !offersDay(offer, day.n))
    return null;
  return (
    <div className="add-current">
      <span>
        <b>{p.name}</b>
        <span className="muted">{offer.on ? `, on Day ${offer.on.n}` : ", not planned"}</span>
      </span>
      <button type="button" className="btn btn-primary" onClick={() => changes.addToDay(id, day.n)}>
        {offerLabel(offer, day.n)}
      </button>
    </div>
  );
}
