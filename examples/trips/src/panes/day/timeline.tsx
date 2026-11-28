/**
 * A day's route, from where it starts to where it ends: the transfer day's airports, then each stop with the leg to
 * it, as the list of stops (use-stop-list.ts) the keys move through. Each stop drags by its handle (ui/lib/drag.ts),
 * here or onto another day, and the line where it would land shows as it moves.
 */
import { Fragment } from "react";
import { CalendarDotsIcon } from "@phosphor-icons/react";
import { useJali } from "jali-layout/react";
import { useServices } from "../../state/services";
import { CITY } from "../../trip/cities";
import type { Day } from "../../trip/plan";
import type { Step } from "../../trip/route";
import { startStopDrag, useDraggedFrom, useDropIndex } from "../../ui/lib/drag";
import type { CursorList } from "../../ui/lib/cursor-list";
import { LegRow } from "./leg-row";
import { Endpoint, Stop } from "./stop-row";

export function Timeline({
  day,
  steps,
  list,
  cursor,
  current,
  hint,
}: {
  day: Day;
  steps: readonly Step[];
  list: CursorList<string>;
  /** The stop the list's cursor is on. */
  cursor: string | null;
  /** The place selected on the map. */
  current: string | null;
  /** The id of the words that say the keys. */
  hint: string;
}) {
  const jali = useJali();
  const { changes } = useServices();
  const draggedId = useDraggedFrom(day.n);
  const dropIndex = useDropIndex(day.n, day.stops.length);
  const start = steps[0]!;
  const end = steps[steps.length - 1]!;
  const transfer = steps.filter((s) => s.role === "airport" || s.role === "landing");
  const visits = steps.filter((s) => s.role === "stop");

  return (
    <div className="timeline" data-drop-day={day.n}>
      <Endpoint step={start} />
      {/* The transfer day's fixed start: to the airport, the flight, the arrival. */}
      {transfer.map((s) => (
        <Fragment key={s.place.id}>
          <LegRow leg={s.legIn!} />
          <Endpoint step={s} />
        </Fragment>
      ))}
      {visits.length ? (
        <ol className="stops" aria-label={`Stops on Day ${day.n}`} {...list.listProps}>
          {visits.map((s, i) => {
            const id = s.place.id;
            return (
              <Fragment key={id}>
                {dropIndex === i ? <li className="drop-line" aria-hidden /> : null}
                <li
                  className="stop-item"
                  data-stop-index={i}
                  data-dragged={draggedId === id || undefined}
                  data-current={current === id || undefined}
                >
                  <LegRow leg={s.legIn!} />
                  <Stop
                    step={s}
                    n={day.n}
                    index={i}
                    cursor={id === cursor}
                    hint={hint}
                    row={list.row(id)}
                    onPointerDown={(e) =>
                      startStopDrag(
                        e,
                        { id, day: day.n, index: i, label: s.place.name },
                        (sid, drop) => changes.addToDay(sid, drop.day, drop.index),
                        jali,
                      )
                    }
                  />
                </li>
              </Fragment>
            );
          })}
          {dropIndex === day.stops.length ? <li className="drop-line" aria-hidden /> : null}
        </ol>
      ) : (
        <div className="day-empty" data-stop-index-none="">
          <CalendarDotsIcon size={22} aria-hidden />
          <p>
            No stops yet. Pick a place in {CITY[day.city].name} on the map or in Explore, then add
            it to Day {day.n}.
          </p>
          {dropIndex >= 0 ? <div className="drop-line" aria-hidden /> : null}
        </div>
      )}
      <LegRow leg={end.legIn!} />
      <Endpoint step={end} />
    </div>
  );
}
