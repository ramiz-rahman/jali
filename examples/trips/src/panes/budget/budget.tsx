/**
 * The budget, as a traveller keeps one: the hotels and the flight booked ahead, then what is left shared evenly
 * between the days, to spend on sights, food and getting around. A day that spends more than that is marked with
 * words and an icon, not colour alone. The charts are drawn by hand in CSS (charts.tsx): by day, each day's spending
 * against its allowance; by category, the whole trip. By day, the days are a list: Budget's layout has the map and
 * the day plan follow it, so moving through the days (J/K or the arrows) shows each one's spending on the map.
 */
import { WalletIcon } from "@phosphor-icons/react";
import { definePane, useCommands, usePaneState, type PaneProps } from "jali-layout/react";
import { oneOf } from "@jali-examples/shared/store";
import { useSummary } from "../../state/services";
import { BUDGET_CATEGORIES, BUDGET_LABEL, SPENDING } from "../../trip/budget";
import * as f from "../../trip/format";
import { Segmented } from "../../ui/atoms/segmented";
import { useDayList } from "../../ui/lib/use-day-list";
import { useMoves } from "../../workspace/use-hub";
import { KIND } from "../../workspace/refs";
import { BudgetField } from "./budget-field";
import { Bookings } from "./bookings";
import { ByCategory, ByDay } from "./charts";
import "./budget.css";

type View = "day" | "category";

function BudgetPane({ node, focused, select, inPeek }: PaneProps) {
  const moves = useMoves();
  const summary = useSummary();
  const { plan, budget: b } = summary;
  const [view, setView] = usePaneState<View>("view", "day", { parse: oneOf(["day", "category"]) });
  // The days lead the map and the day plan, as the overview's do.
  const list = useDayList({
    node,
    select,
    inPeek,
    focused,
    days: plan.days.map((d) => d.n),
    onOpen: moves.showDay,
  });
  useCommands(inPeek || view !== "day" ? [] : list.commands);

  return (
    <div className="pane-body budget">
      <header className="budget-head">
        <div>
          <p className="budget-total">
            <span className="num">{f.moneyRound(b.total)}</span>
          </p>
          <p className="muted">
            planned of a {f.moneyRound(b.budget)} budget,{" "}
            {b.left >= 0 ? (
              <>{f.moneyRound(b.left)} left</>
            ) : (
              <b className="over-text">{f.moneyRound(-b.left)} over</b>
            )}
          </p>
        </div>
        <BudgetField budget={plan.budget} disabled={inPeek} />
      </header>

      <Bookings budget={b} disabled={inPeek} />

      <div className="budget-toolbar">
        <h3 className="budget-heading">
          {view === "day" ? (
            <>
              <span className="num">{f.money(b.allowance)}</span> a day to spend
            </>
          ) : (
            "The whole trip"
          )}
        </h3>
        <Segmented
          label="Show by"
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: "By day" },
            { value: "category", label: "By category" },
          ]}
        />
      </div>
      <ul className="budget-key" aria-label="Categories">
        {(view === "day" ? SPENDING : BUDGET_CATEGORIES).map((c) => (
          <li key={c} data-cat={c}>
            {BUDGET_LABEL[c]}
          </li>
        ))}
      </ul>

      {view === "day" ? <ByDay summary={summary} list={list} /> : <ByCategory budget={b} />}

      <p className="budget-note muted small">
        <WalletIcon size={14} aria-hidden /> The hotels and the flight are booked ahead. What is
        left of the budget, {f.money(Math.max(0, b.budget - b.booked))}, is shared between the{" "}
        {plan.days.length} days for sights, food and getting around. A leg's mode counts on its day,
        so a scooter instead of a taxi in Phuket shows here. Every price in this example is made up.
      </p>
    </div>
  );
}

export const budget = definePane(KIND.budget, {
  title: "Budget",
  icon: WalletIcon,
  // By day, a list of days: with none selected, it starts on the one its following day plan shows.
  selects: KIND.day,
  width: { min: 340, comfortable: 460, max: 640 },
  height: { min: 300 },
  Component: BudgetPane,
});
