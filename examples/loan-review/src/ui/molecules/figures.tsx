/**
 * The underwriting figures drawn: a ratio as a gauge against its program limit, the new payment as a stacked bar
 * with its lines, and a book of mortgages in a few numbers. A gauge is what its signal measured (model/signals),
 * in its signal's tone, so "What to check" and the Application view draw the same one.
 */
import type { ReactNode } from "react";
import type { RatioGauge, RatioSignal, Tone } from "../../model/signals";
import type { Book, Housing } from "../../model/underwriting";
import { pct, plural, usd } from "../format";

/** One ratio on a track, with the program's limit marked, in its signal's tone. */
export function Gauge({ gauge, tone }: { gauge: RatioGauge; tone: Tone }) {
  const { label, value, at, limit, limitLabel, note } = gauge;
  const [min, max] = gauge.scale;
  const place = (v: number) => `${Math.max(0, Math.min(1, (v - min) / (max - min))) * 100}%`;
  return (
    <div className="rv-gauge" data-tone={tone}>
      <div className="rv-gauge-head">
        <span className="rv-gauge-label">{label}</span>
        <span className="rv-gauge-value">{value}</span>
      </div>
      <div className="rv-gauge-track" aria-hidden>
        <span className="rv-gauge-fill" style={{ width: place(at) }} />
        <span className="rv-gauge-limit" style={{ left: place(limit) }} />
      </div>
      <div className="rv-gauge-foot">
        <span>{note}</span>
        <span>{limitLabel}</span>
      </div>
    </div>
  );
}

/** The ratios an application qualifies on, each against its limit. */
export const Qualifiers = ({ ratios }: { ratios: RatioSignal[] }) => (
  <div className="rv-gauges">
    {ratios.map((r) => (
      <Gauge key={r.id} gauge={r.gauge} tone={r.tone} />
    ))}
  </div>
);

const LINES: [key: keyof Omit<Housing, "total">, label: string][] = [
  ["principalInterest", "Principal & interest"],
  ["firstLien", "First mortgage"],
  ["tax", "Property tax"],
  ["insurance", "Homeowners insurance"],
  ["mortgageInsurance", "Mortgage insurance"],
  ["hoa", "HOA dues"],
];

/** The monthly housing payment: one stacked bar, then each line with its amount. */
export function PaymentBreakdown({ housing }: { housing: Housing }) {
  const lines = LINES.filter(([k]) => housing[k] > 0);
  return (
    <div className="rv-pay">
      <div className="rv-pay-bar" role="img" aria-label={`${usd(housing.total)} a month`}>
        {lines.map(([k, label]) => (
          <span
            key={k}
            data-line={k}
            style={{ flexGrow: housing[k] }}
            title={`${label}: ${usd(housing[k])}`}
          />
        ))}
      </div>
      <dl className="rv-pay-lines">
        {lines.map(([k, label]) => (
          <div key={k} data-line={k}>
            <dt>
              <i aria-hidden />
              {label}
            </dt>
            <dd>{usd(housing[k])}</dd>
          </div>
        ))}
        <div className="rv-pay-total">
          <dt>Total a month</dt>
          <dd>{usd(housing.total)}</dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * An officer's book in a few numbers. Its delinquent loans are other borrowers', so they are said plainly, not in
 * the colour that marks a problem with the application in review.
 */
export function BookStats({ book, pipeline }: { book: Book; pipeline?: number | undefined }) {
  return (
    <dl className="rv-stats">
      {pipeline !== undefined ? (
        <Stat label="In pipeline" value={pipeline} note="applications" />
      ) : null}
      <Stat
        label="Open loans"
        value={book.open}
        note={book.borrowers !== book.open ? plural(book.borrowers, "borrower") : undefined}
      />
      <Stat label="Balance" value={usd(book.balance)} />
      <Delinquent book={book} plain />
    </dl>
  );
}

/** What a book has borrowed and owes now: the first two of a list's totals. Not `counted` where the title says how many. */
export const BookTotals = ({ book, counted = true }: { book: Book; counted?: boolean }) => (
  <>
    <Stat
      label="Originated"
      value={usd(book.originated)}
      note={counted ? plural(book.loans, "loan") : undefined}
    />
    <Stat
      label="Owed now"
      value={book.balance ? usd(book.balance) : "Nothing"}
      note={
        book.open
          ? `${plural(book.open, "open loan")} · ${usd(book.monthly)} a month`
          : "all paid off"
      }
    />
  </>
);

/** "Delinquent": how many loans, and what they put at risk; in the risk colour unless `plain`. */
export const Delinquent = ({ book, plain = false }: { book: Book; plain?: boolean }) => (
  <Stat
    label="Delinquent"
    value={book.delinquent ? plural(book.delinquent, "loan") : "None"}
    note={
      book.delinquent
        ? `${usd(book.delinquentBalance)} · ${pct(book.delinquent / Math.max(1, book.open))} of open`
        : undefined
    }
    tone={book.delinquent && !plain ? "risk" : undefined}
  />
);

/** One number in a stats strip (`rv-stats`), with a note under it; `tone` colours a number that needs a look. */
export const Stat = ({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: Extract<Tone, "warn" | "risk"> | undefined;
}) => (
  <div data-tone={tone}>
    <dt>{label}</dt>
    <dd>{value}</dd>
    {note ? <dd className="rv-note">{note}</dd> : null}
  </div>
);
