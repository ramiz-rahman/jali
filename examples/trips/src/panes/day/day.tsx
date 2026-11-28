/**
 * One day of the trip: its stops in order, from the city's hotel and back, with the leg between each pair (the
 * city's own modes, its minutes and its fare), and the day's totals. The transfer day starts at the other city's
 * hotel, with the ride to the airport and the flight, before its stops. Reorder by dragging a stop's handle (also
 * onto another day's pane, or a day in the overview) or with Alt+↑ and Alt+↓; change a leg's mode; "Optimise order"
 * finds the quickest order and says what it saved, with Undo.
 */
import { useId, useRef } from "react";
import { CalendarDotsIcon } from "@phosphor-icons/react";
import { definePane, useCommands, useJaliModel, type PaneProps } from "jali-layout/react";
import { useServices, useSummary } from "../../state/services";
import { dayNumber } from "../../trip/bundled-plan";
import type { Day } from "../../trip/plan";
import { CITY } from "../../trip/cities";
import * as f from "../../trip/format";
import type { DaySummary } from "../../trip/summary";
import { DayMark } from "../../ui/atoms/day-mark";
import { Empty } from "../../ui/atoms/empty";
import { useTopOnChange } from "../../ui/lib/scroll-top";
import { onlyDayPane } from "../../workspace/hub";
import { KIND } from "../../workspace/refs";
import { useSelectedPlace } from "../../workspace/use-hub";
import { AddCurrent } from "./add-current";
import { DayStats, Optimise, optimiseCommand } from "./day-stats";
import { Suggestions } from "./suggestions";
import { Timeline } from "./timeline";
import { useStopList } from "./use-stop-list";
import "./day.css";

const dayParams = { n: dayNumber };

function DayPane(props: PaneProps<typeof dayParams>) {
  const summary = useSummary();
  const day = summary.day(props.params.n);
  if (!day)
    return (
      <Empty title={`There is no Day ${props.params.n}`}>
        This trip has {summary.plan.days.length} days.
      </Empty>
    );
  return <DayBody {...props} summary={day} />;
}

/** The day's mark, its date and where it is (from the other city, on the transfer day), and its title. */
function DayHead({ day }: { day: Day }) {
  const city = CITY[day.city].name;
  return (
    <header className="day-head">
      <DayMark n={day.n} size="lg" />
      <div className="day-head-text">
        <p className="day-date">
          {f.dateLong(day.date)}, {day.from ? `${CITY[day.from].name} to ${city}` : city}
        </p>
        <h3 className="day-title">{day.title}</h3>
      </div>
    </header>
  );
}

function DayBody({ summary, ...pane }: PaneProps<typeof dayParams> & { summary: DaySummary }) {
  const { day, totals } = summary;
  const { focused, paused, inPeek } = pane;
  const { changes } = useServices();
  const { cursor, list } = useStopList(day, pane);
  const current = useSelectedPlace();
  // "Add the selected place to this day" shows in the one day pane, or the focused one when several are open.
  const alone = useJaliModel(onlyDayPane);
  const hint = useId();

  useCommands(inPeek ? [] : [optimiseCommand(summary, changes.optimise), ...list.commands]);

  const body = useRef<HTMLDivElement>(null);
  useTopOnChange(body, day.n);

  return (
    <div ref={body} className="pane-body day" data-day={day.n} data-paused={paused || undefined}>
      <DayHead day={day} />
      <DayStats summary={summary} />
      <Optimise summary={summary} />
      <Timeline
        day={day}
        steps={totals.steps}
        list={list}
        cursor={cursor}
        current={current}
        hint={hint}
      />
      {inPeek ? null : <Suggestions day={day} />}
      <p id={hint} className="sr-only">
        Up and down arrows move between stops. Alt with up or down reorders. M moves to another day.
        Space peeks.
      </p>
      {current && !inPeek && (focused || alone) ? <AddCurrent id={current} day={day} /> : null}
    </div>
  );
}

export const day = definePane(KIND.day, {
  params: dayParams,
  title: ({ n }) => `Day ${n}`,
  icon: CalendarDotsIcon,
  width: { min: 300, comfortable: 360, max: 480 },
  height: { min: 320 },
  Component: DayPane,
});
