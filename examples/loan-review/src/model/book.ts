/**
 * The loan book, as the review reads it: each table once, with its columns' codecs (codec.ts), the reviewer's word
 * for its rows, the order a list of them reads in, and what a link to one is called. The row types, `parse`, which
 * columns link to another table (what a list can be "of") and the tables themselves all come from here, so a column
 * is declared in one place. book.test.ts checks the columns against the database's own (examples/shared). Pure.
 */
import type { Row } from "@jali-examples/shared/data/types";
import {
  flag,
  int,
  nullable,
  oneOf,
  reader,
  real,
  ref,
  table,
  text,
  type Codec,
  type Ref,
  type RowOf,
} from "./codec";
import { APPLICATION_STATUSES, MORTGAGE_STATUSES, PAYMENT_STATUSES } from "./statuses";

const PROGRAMS = ["Conventional", "FHA", "VA", "USDA", "Jumbo", "HELOC", "Home equity"] as const;
const PURPOSES = [
  "Purchase",
  "Rate-and-term refinance",
  "Cash-out refinance",
  "Home equity line",
  "Home equity loan",
] as const;
const OCCUPANCIES = ["Primary residence", "Second home", "Investment"] as const;

/** The loan program: what its guidelines are (programs.ts). */
export type Program = (typeof PROGRAMS)[number];
/** What the loan is for. */
export type Purpose = (typeof PURPOSES)[number];
/** Whether the borrower lives in the home. */
export type Occupancy = (typeof OCCUPANCIES)[number];

/** How the rate moves: fixed for the term, variable (a HELOC), or an ARM, fixed for its first years. */
export type RateType =
  | { kind: "fixed" }
  | { kind: "variable" }
  | { kind: "arm"; fixedYears: number; adjustsMonths: number };

/** "7/6 ARM" is fixed 7 years, then adjusts every 6 months; "Variable" is a line's; anything else is fixed. */
export const rateType: Codec<RateType> = (v) => {
  const arm = /^(\d+)\/(\d+) ARM$/.exec(text(v));
  if (arm) return { kind: "arm", fixedYears: Number(arm[1]), adjustsMonths: Number(arm[2]) };
  return { kind: v === "Variable" ? "variable" : "fixed" };
};

const program = oneOf(PROGRAMS);

const applications = table({
  noun: "Application",
  order: "submitted_at DESC",
  columns: {
    id: int,
    borrower_id: ref("borrowers"),
    property_id: ref("properties"),
    loan_officer_id: ref("loan_officers"),
    program,
    purpose: oneOf(PURPOSES),
    occupancy: oneOf(OCCUPANCIES),
    /** Stored as "Fixed", "Variable" (a HELOC) or an ARM's "7/6 ARM". */
    rate_type: rateType,
    amount_cents: int,
    purchase_price_cents: nullable(int),
    /** The note rate, in percent: 7.125. */
    note_rate: real,
    term_months: int,
    submitted_at: text,
    status: oneOf(APPLICATION_STATUSES, "unknown"),
  },
});

const borrowers = table({
  noun: "Borrower",
  order: "name ASC",
  columns: {
    id: int,
    name: text,
    co_borrower: nullable(text),
    employer: text,
    job_title: text,
    years_employed: int,
    annual_income_cents: int,
    credit_score: int,
    /** Monthly debts other than housing: cars, cards, student loans. */
    monthly_debts_cents: int,
    liquid_assets_cents: int,
    first_time_buyer: flag,
    veteran: flag,
    customer_since: text,
    loan_officer_id: ref("loan_officers"),
  },
});

const properties = table({
  noun: "Property",
  order: "id ASC",
  columns: {
    id: int,
    address: text,
    city: text,
    state: text,
    zip: text,
    property_type: text,
    year_built: int,
    value_cents: int,
    annual_tax_cents: int,
    annual_insurance_cents: int,
    monthly_hoa_cents: int,
    /** FEMA flood zone: X is minimal risk; A and V zones need flood insurance. */
    flood_zone: text,
  },
});

const officers = table({
  noun: "Loan officer",
  order: "name ASC",
  columns: { id: int, name: text, nmls_id: text, branch: text, phone: text, email: text },
});

const mortgages = table({
  noun: "Mortgage",
  order: "originated_on DESC",
  columns: {
    id: int,
    borrower_id: ref("borrowers"),
    property_id: ref("properties"),
    loan_officer_id: ref("loan_officers"),
    program,
    /** 1 for a first mortgage, 2 for a second lien. */
    lien_position: int,
    rate_type: rateType,
    original_amount_cents: int,
    note_rate: real,
    term_months: int,
    originated_on: text,
    balance_cents: int,
    monthly_payment_cents: int,
    status: oneOf(MORTGAGE_STATUSES, "unknown"),
    closed_on: nullable(text),
  },
});

const payments = table({
  noun: "Payment",
  order: "due_on ASC",
  columns: {
    id: int,
    mortgage_id: ref("mortgages"),
    due_on: text,
    paid_on: nullable(text),
    amount_cents: int,
    status: oneOf(PAYMENT_STATUSES, "unknown"),
  },
});

/** The loan book's tables, by their name in the database. */
export const BOOK = {
  loan_applications: applications,
  borrowers,
  properties,
  loan_officers: officers,
  mortgages,
  payments,
};
export type BookTable = keyof typeof BOOK;
/** Each loan-book table's row type. */
export type BookRows = { [T in BookTable]: RowOf<(typeof BOOK)[T]["columns"]> };

export type Application = BookRows["loan_applications"];
export type Borrower = BookRows["borrowers"];
export type Property = BookRows["properties"];
export type Officer = BookRows["loan_officers"];
export type Mortgage = BookRows["mortgages"];
export type Payment = BookRows["payments"];

/** What a link to a person or a home is called: a person by name, a home by its street address. */
const NAMED = {
  borrowers: (b: Borrower) => b.name,
  properties: (p: Property) => p.address,
  loan_officers: (o: Officer) => o.name,
} satisfies { [T in BookTable]?: (row: BookRows[T]) => string };
/** The tables whose rows have a name. */
export type Named = keyof typeof NAMED;
/** A row's name, as a link to it says it. */
export const nameOf = <T extends Named>(table: T, row: BookRows[T]): string =>
  (NAMED[table] as (row: BookRows[T]) => string)(row);

/** Whether `table` is one of the loan book's (a link may name any table the database has). */
export const isBookTable = (table: string): table is BookTable => Object.hasOwn(BOOK, table);

/** Reads a row of each table as its type. */
export const parse = Object.fromEntries(
  Object.entries(BOOK).map(([name, t]) => [name, reader(t.columns)]),
) as { [T in BookTable]: (r: Row) => BookRows[T] };

/**
 * Rows of a table read one by one: those the review can read, and why each other one couldn't be. For a list a person
 * picks from (the queue), where one row the review doesn't know must not hide the others. A read the review decides on
 * (a borrower's mortgages, which qualifying counts) reads whole and fails instead: leaving a row out would change the
 * answer.
 */
export function readEach<T extends BookTable>(table: T, rows: readonly Row[]) {
  const read: BookRows[T][] = [];
  const unread: string[] = [];
  for (const r of rows) {
    try {
      read.push(parse[table](r));
    } catch (e) {
      unread.push(e instanceof Error ? e.message : String(e));
    }
  }
  return { read, unread };
}

/** A table's columns that link to another table's rows: what a list of its rows can be "of". */
type RefColumns<T extends BookTable> = {
  [K in keyof (typeof BOOK)[T]["columns"]]: (typeof BOOK)[T]["columns"][K] extends Ref<string>
    ? K
    : never;
}[keyof (typeof BOOK)[T]["columns"]];
/** Any table's columns that link to another's. */
export type ListColumn = { [T in BookTable]: RefColumns<T> }[BookTable];

/** Whether `column` of `table` links to another table's rows (a link may name any column). */
export const isListColumn = (table: BookTable, column: string): column is ListColumn => {
  const read: unknown = (BOOK[table].columns as Record<string, unknown>)[column];
  return typeof read === "function" && "refers" in read;
};
