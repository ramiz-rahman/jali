/**
 * How a column of the database is read into the review's type: a codec per column, and a table as its columns
 * (book.ts declares the loan book with these). The data layer hands back untyped rows; a table's codecs read each one,
 * once, into numbers, strings and the review's own unions. Pure, and deliberately plain: a codec is a function.
 */
import type { Row } from "@jali-examples/shared/data/types";

/** One cell as the data layer gives it. */
type Cell = Row[string] | undefined;
/** Reads one cell as `T`. */
export type Codec<T> = (v: Cell) => T;
/** A table's columns, each with its codec. */
type Columns = Record<string, Codec<unknown>>;
/** A row of a table with these columns, read. */
export type RowOf<C extends Columns> = { [K in keyof C]: ReturnType<C[K]> };

/** A whole number. */
export const int: Codec<number> = (v) => Number(v ?? 0);
/** A number with a fraction: a rate. */
export const real: Codec<number> = (v) => Number(v ?? 0);
/** Text. */
export const text: Codec<string> = (v) => (v == null ? "" : String(v));
/** A yes or no, stored as 1 or 0. */
export const flag: Codec<boolean> = (v) => Number(v) === 1;
/** A cell that may be empty: null when it is. */
export const nullable =
  <T>(read: Codec<T>): Codec<T | null> =>
  (v) =>
    v == null ? null : read(v);

/**
 * One of `values`. Anything else is `otherwise` when there is one (a status the review doesn't know reads as
 * "unknown", and says so); without one the row can't be read, and the read that met it fails with what it met,
 * rather than read it as something it isn't (an unknown program underwritten by another's rules).
 */
export const oneOf =
  <T extends string>(values: readonly T[], otherwise?: T): Codec<T> =>
  (v) => {
    const known = values.find((x) => x === v) ?? otherwise;
    if (known === undefined) throw new Error(`"${String(v)}" isn't one the review knows`);
    return known;
  };

/** An id of a row of `table`: a whole number, marked as a link to that table. */
export type Ref<T extends string> = Codec<number> & { refers: T };
export const ref = <T extends string>(table: T): Ref<T> =>
  Object.assign((v: Cell) => int(v), { refers: table });

/** A table: the reviewer's word for its rows, the order a list of them reads in, and its columns. */
export interface Table<C extends Columns> {
  noun: string;
  /** How a list of its rows is ordered, as SQL says it. */
  order: string;
  columns: C;
}

/** A table, its row type read from its columns. */
export const table = <C extends Columns>(def: Table<C>) => def;

/** Reads a row of a table with `columns`. */
export const reader =
  <C extends Columns>(columns: C) =>
  (r: Row): RowOf<C> =>
    Object.fromEntries(
      Object.entries(columns).map(([name, read]) => {
        try {
          return [name, read(r[name])];
        } catch (e) {
          throw new Error(
            `Row ${String(r.id)}: ${name} ${e instanceof Error ? e.message : String(e)}`,
            { cause: e },
          );
        }
      }),
    ) as RowOf<C>;
