/**
 * The trip at a glance: the dates, a hotel in each city, the budget so far, and the days as a list, by city. The
 * list drives the rest: moving through it (J/K or the arrows) selects a day, and the day plan and the map that follow
 * it show that day. A stop dragged onto a day here moves to the end of that day.
 */
import { Fragment } from "react";
import { ArrowCounterClockwiseIcon, SuitcaseRollingIcon } from "@phosphor-icons/react";
import { definePane, useCommands, useJali, type PaneProps } from "jali-layout/react";
import { useServices, useSummary } from "../../state/services";
import { CITIES, CITY } from "../../trip/cities";
import { daysIn, hotelOf } from "../../trip/plan";
import { useDropDay } from "../../ui/lib/drag";
import * as f from "../../trip/format";
import { Photo } from "../../ui/molecules/photo";
import { photoOf } from "../../trip/photos";
import { scrollIntoRow } from "../../ui/lib/scroll-into-row";
import { useDayList } from "../../ui/lib/use-day-list";
import { dayPaneOf } from "../../workspace/hub";
import { KIND } from "../../workspace/refs";
import { useMoves } from "../../workspace/use-hub";
import { BudgetSummary } from "./budget-summary";
import { DayRow } from "./day-row";
import "./trip.css";

function TripPane({ node, focused, select, inPeek }: PaneProps) {
  const jali = useJali();
  const services = useServices();
  const moves = useMoves();
  const summary = useSummary();
  const { plan } = summary;
  const dropDay = useDropDay();
  const cities = CITIES.map((c) => ({ c, hotel: hotelOf(plan, c), days: daysIn(plan, c) }));
  const first = plan.days[0]!;
  const last = plan.days[plan.days.length - 1]!;
  const list = useDayList({
    node,
    select,
    inPeek,
    focused,
    days: plan.days.map((d) => d.n),
    onOpen: moves.showDay,
    // Where the days sit in a row that scrolls (Days), the one chosen comes into view; focus stays here.
    onMove: (n) => {
      const pane = dayPaneOf(jali.model(), n);
      if (pane) scrollIntoRow(pane.id);
    },
    numberKeys: true,
  });

  useCommands(
    inPeek
      ? []
      : [
          ...list.commands,
          ...cities.map(({ c, hotel }) => ({
            id: `hotel-${c}`,
            title: `Show ${hotel.name}, the hotel in ${CITY[c].name}`,
            run: () => moves.select(hotel.id, { open: true }),
          })),
        ],
  );

  return (
    <div className="pane-body trip">
      <header className="trip-head">
        <div className="trip-covers">
          {cities.map(({ c, days }) => (
            <div key={c} className="trip-cover">
              <Photo photo={photoOf(`cover-${c}`)} size="small" alt="" credit eager />
              <span className="trip-cover-text">
                <b>{CITY[c].name}</b>
                <span>
                  {days.length} {days.length === 1 ? "night" : "nights"}
                </span>
              </span>
            </div>
          ))}
        </div>
        <p className="trip-kicker">
          <SuitcaseRollingIcon size={16} aria-hidden /> {plan.days.length} days
        </p>
        <h3 className="trip-city">{plan.name}</h3>
        <p className="trip-dates">
          {f.date(first.date)} to {f.date(last.date)} {last.date.slice(0, 4)}
        </p>
        <div className="trip-hotels">
          {cities.map(({ c, hotel }) => (
            <button
              key={c}
              type="button"
              className="trip-hotel"
              onClick={() => moves.select(hotel.id, { open: true })}
            >
              <Photo photo={photoOf(hotel.id)} className="trip-hotel-photo" />
              <span>
                <b>{hotel.name}</b>
                <span className="muted">
                  {CITY[c].name}, {f.money(hotel.price)} a night
                </span>
              </span>
            </button>
          ))}
        </div>
      </header>

      <BudgetSummary budget={summary.budget} />

      <div className="trip-days" {...list.listbox}>
        {summary.days.map((s, i) => (
          <Fragment key={s.day.n}>
            {i === 0 || summary.days[i - 1]!.day.city !== s.day.city ? (
              <div className="trip-city-head" role="presentation">
                {CITY[s.day.city].name}
              </div>
            ) : null}
            <DayRow summary={s} option={list.option(s.day.n)} dropping={dropDay === s.day.n} />
          </Fragment>
        ))}
      </div>

      <footer className="trip-foot">
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => services.changes.resetPlan()}
        >
          <ArrowCounterClockwiseIcon size={14} aria-hidden /> Reset the trip
        </button>
      </footer>
    </div>
  );
}

export const trip = definePane(KIND.trip, {
  title: "Trip",
  icon: SuitcaseRollingIcon,
  // A list of days: with no day selected, it starts on the one its following day plan shows.
  selects: KIND.day,
  width: { min: 260, comfortable: 300, max: 360 },
  height: { min: 360 },
  Component: TripPane,
});
