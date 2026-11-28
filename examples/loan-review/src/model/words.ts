/**
 * How the review says a loan: its product, term and rate, liens, payments, a borrower's record and who they are, in
 * an underwriter's words. Amounts, dates and counts in general are the app's (ui/format.ts). Pure.
 */
import { monthYear, plural, usd } from "../ui/format";
import { guidelines, isLine } from "./programs";
import type { Mortgage, Program, Purpose, RateType } from "./book";
import type { Book, Paid } from "./underwriting";

/** A term in months, as said: "30-year", "15-year", "18 months". */
const term = (months: number) => (months % 12 ? `${months} months` : `${months / 12}-year`);

/**
 * A loan's term as said, or a line's draw and repayment: "30-year", "10-year draw, 20-year repayment"; `brief`, a
 * line's draw alone: "10-year draw".
 */
export function loanTerm(x: { program: Program; term_months: number }, brief = false) {
  const draw = guidelines(x.program).draw;
  if (!draw) return term(x.term_months);
  const drawn = `${draw.drawYears}-year draw`;
  return brief ? drawn : `${drawn}, ${draw.repayYears}-year repayment`;
}

/** How the rate moves, in a sentence: "fixed", "variable", "7/6 ARM". */
export const rateKind = ({ rate_type: r }: { rate_type: RateType }) =>
  r.kind === "arm" ? `${r.fixedYears}/${r.adjustsMonths} ARM` : r.kind;

/** The product as a reviewer says it: "Conventional 30-year fixed", "Home equity loan, 15-year fixed", "HELOC". */
export function product(loan: { program: Program; term_months: number; rate_type: RateType }) {
  if (isLine(loan)) return loan.program;
  const name = guidelines(loan.program).productName;
  return `${name ? `${name},` : loan.program} ${term(loan.term_months)} ${rateKind(loan)}`;
}

/** What the amount is called, in short: a line or a loan. */
export const amountShort = (x: { program: Program }) => (isLine(x) ? "Line" : "Loan");
/** What the amount is called: "Line amount", "Loan amount". */
export const amountLabel = (x: { program: Program }) => `${amountShort(x)} amount`;

/** A purpose in the queue's few words. */
const PURPOSE_SHORT: Record<Purpose, string> = {
  Purchase: "purchase",
  "Rate-and-term refinance": "refinance",
  "Cash-out refinance": "cash-out",
  "Home equity line": "line",
  "Home equity loan": "loan",
};
export const purposeShort = (purpose: Purpose) => PURPOSE_SHORT[purpose];

/** A mortgage's lien as an ordinal, "1st" or "2nd", and as a word, "first" or "second". */
const lienOrdinal = (mortgage: Pick<Mortgage, "lien_position">) =>
  mortgage.lien_position === 2 ? "2nd" : "1st";
export const lienWord = (mortgage: Pick<Mortgage, "lien_position">) =>
  mortgage.lien_position === 2 ? "second" : "first";
/** A mortgage by its lien and when it began: "2nd lien · Jun 2021". */
export const lienLine = (mortgage: Pick<Mortgage, "lien_position" | "originated_on">) =>
  `${lienOrdinal(mortgage)} lien · ${monthYear(mortgage.originated_on)}`;

/** Months of reserves as said: "3.9 mo", or whole years from two: "6 years". */
export const reserveSpan = (months: number) =>
  months >= 24 ? `${Math.floor(months / 12)} years` : `${months.toFixed(1)} mo`;

/** Whole years between two ISO dates, "less than a year" under one. */
export function tenure(since: string, until: string): string {
  const from = new Date(since),
    to = new Date(until);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return "";
  const years = Math.floor((to.getTime() - from.getTime()) / (365.25 * 864e5));
  return years < 1 ? "less than a year" : plural(years, "year");
}

/** "11 of 12 on time", or "11 of 12 payments on time". */
export const onTime = (paid: Paid, noun?: string) =>
  `${paid.onTime} of ${paid.total}${noun ? ` ${noun}` : ""} on time`;

/**
 * What wasn't on time, and when the latest of it was due, since a payment missed last month reads differently from
 * one eleven months ago: "1 missed, Mar 2026", "1 late, 2 missed, latest Mar 2026".
 */
export function offTime(paid: Paid) {
  const what = [paid.late && `${paid.late} late`, paid.missed && `${paid.missed} missed`]
    .filter(Boolean)
    .join(", ");
  if (!paid.lastOffDue) return what;
  const when = monthYear(paid.lastOffDue);
  return `${what}, ${paid.late + paid.missed > 1 ? `latest ${when}` : when}`;
}

/** What a borrower owes us now, in a line: "$412,000 owed", "Paid in full", "None". */
export const owed = (book: Book) =>
  book.loans ? (book.open ? `${usd(book.balance)} owed` : "Paid in full") : "None";

/** A borrower's mortgages with us, in a line: "3 loans · 1 delinquent · 11 of 12 payments on time". */
export function historyLine(book: Book, paid: Paid | undefined) {
  if (!book.loans) return "No payment history with us";
  return [
    plural(book.loans, "loan"),
    book.delinquent && `${book.delinquent} delinquent`,
    paid?.total && onTime(paid, "payments"),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Who is borrowing: "Emily & James Carter", "Marcus Johnson". */
export function household(name: string, coBorrower: string | null) {
  if (!coBorrower) return name;
  const [first, ...last] = name.split(" ");
  const [coFirst, ...coLast] = coBorrower.split(" ");
  const surname = last.join(" ");
  return surname === coLast.join(" ")
    ? `${first} & ${coFirst} ${surname}`
    : `${name} & ${coBorrower}`;
}

/** The city and state of an address: "Austin, TX". */
export const cityState = (place: { city: string; state: string }) =>
  `${place.city}, ${place.state}`;

/** The city line of an address: "Austin, TX 78704". */
export const cityLine = (place: { city: string; state: string; zip: string }) =>
  `${cityState(place)} ${place.zip}`;

/** A loan officer's licence, as reviewers cite it: "NMLS #1548170". */
export const nmls = (officer: { nmls_id: string }) => `NMLS #${officer.nmls_id}`;
