/**
 * What the review reads from the database, typed (model/book.ts). A pane that is out of sight stops reading: every
 * hook here reads Jali's `usePaused()`, its pane's `paused`, which is false outside a pane, for the header and the
 * queue.
 */
import { useCallback, useMemo } from "react";
import {
  isLoading,
  useRecord,
  useRows,
  useRowsMany,
  type Q,
} from "@jali-examples/shared/data/hooks";
import type { RowsQuery } from "@jali-examples/shared/data/types";
import { assess, type Assessment } from "../model/assessment";
import type { Case } from "../model/case";
import {
  BOOK,
  parse,
  readEach,
  type BookRows,
  type BookTable,
  type Mortgage,
  type Application,
  type Borrower,
  type Officer,
  type Property,
  type Payment,
} from "../model/book";
import { bookOf, paidOf, type Qualifying } from "../model/underwriting";
import { applicationsFrom, loansBy, mortgagesOf, type ListRef } from "../workspace/refs";
import { usePaused } from "jali-layout/react";

/**
 * The most rows each read asks for (the data layer reads 100 without a limit). Each is above what the sample holds,
 * so nothing is cut short.
 */
export const MOST = {
  /** Every application: the parties read them all before the page opens, and so does the queue. */
  applications: 500,
  /** A list's rows, wherever it is read: a borrower's mortgages (qualifying counts every open one), an officer's
   *  book and pipeline, a list pane. */
  list: 500,
  /** Every borrower, for their names. */
  borrowers: 400,
  /** One mortgage's payments: the last year's. */
  payments: 100,
} as const;

/** A read a pane can gate on: its data (null for a record that isn't there), whether it is loading or failed, a retry. */
export interface Read<T> extends Q<T> {
  refetch: () => unknown;
}

/** What reading a query's data as the review's type gave: the data, or why a row couldn't be read. */
type Parsed<T> = { data: T | undefined } | { data: undefined; error: unknown };
const tryRead = <T>(read: () => T | undefined): Parsed<T> => {
  try {
    return { data: read() };
  } catch (error) {
    return { data: undefined, error };
  }
};

/**
 * A query's state as a pane gates on it, with its data read as the review's type. A row the review can't read (a
 * value it doesn't know: model/codec.ts) fails the read, with what it met, as a failed fetch would.
 */
function readOf<T>(q: Q<unknown> & { refetch: () => unknown }, parsed: Parsed<T>): Read<T> {
  return {
    data: parsed.data,
    isLoading: isLoading(q),
    isError: q.isError || "error" in parsed,
    error: "error" in parsed ? parsed.error : q.error,
    refetch: q.refetch,
  };
}

/** The rows of a loan-book table, read as their type, with the read's state. No `query`: nothing is read. */
export function useBookQuery<T extends BookTable>(
  table: T,
  query: RowsQuery | undefined,
): Read<BookRows[T][]> {
  const q = useRows(table, query ?? {}, { paused: usePaused() || !query });
  return readOf(
    q,
    useMemo(() => tryRead(() => q.data?.rows.map(parse[table])), [q.data, table]),
  );
}

/** Rows of a loan-book table, read as their type; undefined until they load. No `query`: nothing is read. */
export const useBookRows = <T extends BookTable>(table: T, query: RowsQuery | undefined) =>
  useBookQuery(table, query).data;

/** Rows of a loan-book table read one by one (`readEach`): the ones the review can read, and why the others can't be. */
export function useEachBookRow<T extends BookTable>(table: T, query: RowsQuery) {
  const q = useRows(table, query, { paused: usePaused() });
  return useMemo(
    () => (q.data ? readEach(table, q.data.rows) : { read: undefined, unread: [] }),
    [q.data, table],
  );
}

/** One record, read as its type, with the read's state: null when the database doesn't have it. No `id`: nothing is read. */
export function useBookRecordQuery<T extends BookTable>(
  table: T,
  id: number | string | undefined,
): Read<BookRows[T] | null> {
  const q = useRecord(table, String(id ?? ""), { paused: usePaused() || id === undefined });
  return readOf(
    q,
    useMemo(() => tryRead(() => (q.data ? parse[table](q.data) : q.data)), [q.data, table]),
  );
}

/** One record, read as its type; undefined until it loads, or when it isn't there. No `id`: nothing is read. */
export const useBookRecord = <T extends BookTable>(table: T, id: number | undefined) =>
  useBookRecordQuery(table, id).data ?? undefined;

/**
 * What a list shows, as a query: the rows of its table whose column is its value, in the table's order, up to a
 * list's most. A list pane and every view that reads the same rows read them by this, so they share one read.
 */
export const listQuery = ({
  table,
  column,
  value,
}: {
  table: BookTable;
  column: string;
  value: string | number;
}) => ({
  where: { [column]: value },
  orderBy: BOOK[table].order,
  limit: MOST.list,
});

/** The rows a list shows, read as their type; undefined until they load. No `ref`: nothing is read. */
export const useList = <T extends BookTable>(ref: ListRef<T> | undefined) =>
  useBookRows(ref?.params.table ?? ("loan_applications" as T), ref && listQuery(ref.params));

/** How many rows a list shows: one row fetched, the total read. No `ref`: nothing is read. */
export function useListCount(ref: ListRef | undefined) {
  const { table = "loan_applications", column = "id", value = 0 } = ref?.params ?? {};
  return useRows(table, { where: { [column]: value }, limit: 1 }, { paused: usePaused() || !ref })
    .data?.total;
}

/** Every mortgage a borrower has with us, newest first, as their Mortgages view lists them. */
export const useMortgagesOf = (borrower: number | undefined) => useMortgagesRead(borrower).data;

/** The same, as a read: it fails when a mortgage can't be read, rather than staying undefined as if loading. */
function useMortgagesRead(borrower: number | undefined) {
  const ref = borrower === undefined ? undefined : mortgagesOf(borrower);
  return useBookQuery("mortgages", ref && listQuery(ref.params));
}

/** A borrower's name by id, for lists that show many: their number until the names load. The queue reads the same
 *  query, so it is usually cached. */
export function useBorrowerName() {
  const all = useBookRows("borrowers", { orderBy: "id ASC", limit: MOST.borrowers });
  const names = useMemo(() => new Map((all ?? []).map((b) => [b.id, b.name])), [all]);
  return useCallback((id: number) => names.get(id) ?? `Borrower ${id}`, [names]);
}

/**
 * Every payment on these mortgages, oldest first: by mortgage, and, once all have loaded, together and summed up.
 * `mortgages` undefined (still loading) reads nothing and is not ready.
 */
export function usePayments(mortgages: Mortgage[] | undefined) {
  const ids = (mortgages ?? []).map((m) => m.id);
  const results = useRowsMany(
    "payments",
    ids.map((id) => ({ where: { mortgage_id: id }, orderBy: "due_on ASC", limit: MOST.payments })),
    { paused: usePaused() },
  );
  const byMortgage = new Map<number, Payment[]>();
  ids.forEach((id, i) => {
    const data = results[i]?.data;
    if (data) byMortgage.set(id, data.rows.map(parse.payments));
  });
  const ready = mortgages !== undefined && results.every((r) => r.data !== undefined);
  const all = ready ? [...byMortgage.values()].flat() : undefined;
  return { byMortgage, all, paid: all && paidOf(all) };
}

/**
 * A loan officer's book and pipeline, as their lists show them: the mortgages they closed, summed up, and the
 * applications they brought. No officer: nothing is read.
 */
export function useOfficerBook(officer: Officer | undefined) {
  const mortgages = useList(officer && loansBy(officer.id, officer.name));
  return {
    mortgages,
    book: mortgages && bookOf(mortgages),
    pipeline: useList(officer && applicationsFrom(officer.id, officer.name)),
  };
}

/**
 * An application, and who and what it is for: what the header shows, and nothing more (no mortgages or payments).
 * `app` is the read itself, so the header can tell an application that is loading from one the database doesn't
 * have (its data null).
 */
export function useApplication(item: number) {
  const app = useBookRecordQuery("loan_applications", item);
  const row = app.data ?? undefined;
  return {
    app,
    borrower: useBookRecord("borrowers", row?.borrower_id),
    property: useBookRecord("properties", row?.property_id),
  };
}

/**
 * An application as Overview and the Application view read it, in stages. The read itself loads, fails or finds
 * the application gone, as any record does, and a view gates on it (`Loaded`). Then:
 *
 * - `reading`: the application is there, and the rest arrives as it loads: who and what it is for (by the ids on
 *   it), the borrower's mortgages and their payments, and the officer, each undefined until it has, so a view fills
 *   in part by part. What has loaded is assessed already (the loan's own checks, then the credit score).
 * - `qualified`: the borrower, the home and the borrower's mortgages are in, so the application qualifies: its
 *   payment and every ratio. The officer and the payments may still be on their way.
 */
interface Reading extends Omit<Case, "app"> {
  stage: "reading";
  app: Application;
  officer?: Officer | undefined;
  /** Each mortgage's payments, by mortgage id, as they load. */
  byMortgage: Map<number, Payment[]>;
  assessment: Assessment;
}
interface Qualified extends Omit<Reading, "stage" | "borrower" | "property" | "mortgages"> {
  stage: "qualified";
  borrower: Borrower;
  property: Property;
  mortgages: Mortgage[];
  qualifying: Qualifying;
}
export type Assessed = Reading | Qualified;

/** An application assessed, as a read: see `Assessed`. Its data is null when the database doesn't have it. */
export function useAssessment(item: number): Read<Assessed | null> {
  const read = useBookRecordQuery("loan_applications", item);
  const app = read.data ?? undefined;
  const borrower = useBookRecord("borrowers", app?.borrower_id);
  const property = useBookRecord("properties", app?.property_id);
  const officer = useBookRecord("loan_officers", app?.loan_officer_id);
  const mortgagesRead = useMortgagesRead(app?.borrower_id);
  const mortgages = mortgagesRead.data;
  const { byMortgage, all: payments } = usePayments(mortgages);
  const theCase = { borrower, property, mortgages, payments };
  if (!app) return { ...read, data: read.data === null ? null : undefined };
  // A mortgage the review can't read fails the assessment: without it the checks would pass on what is missing.
  if (mortgagesRead.isError)
    return {
      ...read,
      data: undefined,
      isError: true,
      error: mortgagesRead.error,
      refetch: mortgagesRead.refetch,
    };
  const assessment = assess({ app, ...theCase });
  const reading: Reading = { stage: "reading", app, ...theCase, officer, byMortgage, assessment };
  const { qualifying } = assessment;
  return {
    ...read,
    data:
      qualifying && borrower && property && mortgages
        ? { ...reading, stage: "qualified", borrower, property, mortgages, qualifying }
        : reading,
  };
}
