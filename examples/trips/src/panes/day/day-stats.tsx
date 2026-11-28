/** A day's figures at the top of its pane (travel, when it ends, what it spends), and "Optimise the order" below them and in ⌘K. */
import { CheckIcon, SparkleIcon, WarningIcon } from "@phosphor-icons/react";
import type { PaneCommand } from "jali-layout";
import { useServices } from "../../state/services";
import * as f from "../../trip/format";
import { cents } from "../../trip/money";
import type { DaySummary } from "../../trip/summary";
import { Stat } from "../../ui/atoms/stat";

export function DayStats({ summary: { totals, budget } }: { summary: DaySummary }) {
  const start = totals.steps[0]!;
  const end = totals.steps[totals.steps.length - 1]!;
  return (
    <dl className="stats day-stats">
      <Stat
        label="Travel"
        value={f.minutes(totals.travelMin)}
        sub={
          totals.flight
            ? `${f.money(cents(totals.transport + totals.flight))} with the flight`
            : totals.transport
              ? `${f.money(totals.transport)} in fares`
              : "No fares"
        }
      />
      <Stat
        label={end.role === "check-in" ? "Check in by" : "Back by"}
        value={f.clock(totals.endsAt)}
        sub={`Out at ${f.clock(start.leave)}`}
      />
      <Stat
        label="To spend"
        value={f.money(budget.spend)}
        sub={
          budget.over ? (
            <>
              <WarningIcon size={12} weight="bold" aria-hidden /> {f.money(budget.overBy)} over
            </>
          ) : (
            `of ${f.moneyRound(budget.allowance)} a day`
          )
        }
        tone={budget.over ? "over" : undefined}
      />
    </dl>
  );
}

/** ⌘K's "Optimise the order of Day n", disabled when the day is in its quickest order already. */
export const optimiseCommand = (
  { day, best }: DaySummary,
  optimise: (n: number) => void,
): PaneCommand => ({
  id: "optimise",
  title: `Optimise the order of Day ${day.n}`,
  disabled: best.savedMin > 0 ? false : "It is already in its quickest order",
  run: () => optimise(day.n),
});

/** "Optimise the order" when a quicker one saves time, with what it saves; else that the day is in its quickest. */
export function Optimise({ summary: { day, best } }: { summary: DaySummary }) {
  const { changes } = useServices();
  if (best.savedMin <= 0)
    return (
      <p className="day-optimised">
        <CheckIcon size={14} weight="bold" aria-hidden /> In its quickest order
      </p>
    );
  return (
    <button
      type="button"
      className="btn day-optimise"
      onClick={() => changes.optimise(day.n)}
      title="Reorders the stops for the shortest travel. Undo puts them back."
    >
      <SparkleIcon size={15} weight="fill" aria-hidden />
      <span>
        Optimise the order{" "}
        <span className="day-optimise-gain">to save {f.minutes(best.savedMin)}</span>
      </span>
    </button>
  );
}
