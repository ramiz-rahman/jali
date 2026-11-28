/**
 * Mortgages as a list: a borrower's (what they borrowed and how they have paid, newest first), or a book of them, an
 * officer's or a property's (whose loans, and which are delinquent). Both lead with the book's totals.
 */
import { WarningIcon } from "@phosphor-icons/react";
import { Empty } from "@jali-examples/shared/panes/shared/states";
import { useBorrowerName, usePayments } from "../../data/hooks";
import type { Mortgage } from "../../model/book";
import { isDelinquent } from "../../model/statuses";
import { bookOf, paidTone, type Paid } from "../../model/underwriting";
import { offTime, onTime } from "../../model/words";
import { monthYear, plural, usd } from "../../ui/format";
import { mortgageCols as cols } from "../columns/mortgages";
import { BookTotals, Delinquent, Stat } from "../../ui/molecules/figures";
import { Table, View, ViewHead } from "../../ui/molecules/layout";
import type { ListProps } from "./index";

export function BorrowerMortgages({ rows: loans, label }: ListProps<"mortgages">) {
  const { byMortgage, paid } = usePayments(loans);
  const oldest = loans.at(-1);
  if (!oldest) return <NoLoans label={label} />;
  const behind = loans.find(isDelinquent);
  return (
    <View label={label}>
      <ViewHead
        kicker="Mortgages with us"
        title={`${plural(loans.length, "mortgage")} since ${monthYear(oldest.originated_on)}`}
      />
      <dl className="rv-stats rv-stats-strip">
        {/* The title says how many. */}
        <BookTotals book={bookOf(loans)} counted={false} />
        <LastYear paid={paid} />
      </dl>
      {behind ? <DelinquentNote loan={behind} paid={paid} /> : null}
      <Table
        label={label || "Mortgages"}
        rows={loans}
        cols={[
          cols.loan,
          cols.program,
          cols.rate,
          cols.original,
          cols.balance,
          cols.status,
          { ...cols.payments(byMortgage), pri: 3 },
        ]}
      />
    </View>
  );
}

export function BookMortgages({ rows: loans, label }: ListProps<"mortgages">) {
  const name = useBorrowerName();
  if (!loans.length) return <NoLoans label={label} />;
  const b = bookOf(loans);
  return (
    <View label={label}>
      <ViewHead kicker="Mortgages" title={label} />
      <dl className="rv-stats rv-stats-strip">
        <BookTotals book={b} />
        <Delinquent book={b} />
      </dl>
      <Table
        label={label || "Mortgages"}
        rows={loans}
        cols={[
          cols.borrower(name),
          { ...cols.loan, pri: 2 },
          cols.program,
          cols.rate,
          cols.original,
          cols.balance,
          cols.status,
        ]}
      />
    </View>
  );
}

const NoLoans = ({ label }: { label: string }) => (
  <View label={label}>
    <Empty
      title="No mortgages with us"
      hint="A new customer: there is no payment history to read."
    />
  </View>
);

/** How the last twelve months' payments went: a late or missed one is to look at (`paidTone`), as Overview says it. */
function LastYear({ paid }: { paid: Paid | undefined }) {
  const off = paid && paidTone(paid) === "warn";
  return (
    <Stat
      label="Last 12 months"
      value={paid ? (paid.total ? onTime(paid) : "No payments due") : "…"}
      note={off ? offTime(paid) : undefined}
      tone={off ? "warn" : undefined}
    />
  );
}

/** The delinquent loan, said in a sentence. */
const DelinquentNote = ({ loan, paid }: { loan: Mortgage; paid: Paid | undefined }) => (
  <p className="rv-alert" role="note">
    <WarningIcon size={14} aria-hidden />
    The {loan.program} loan from {monthYear(loan.originated_on)} is delinquent:{" "}
    {usd(loan.balance_cents)} owed
    {paid?.missed ? `, ${plural(paid.missed, "payment")} missed` : ""}.
  </p>
);
