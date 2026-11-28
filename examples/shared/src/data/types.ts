/**
 * The sample database: the data contract. Spec §18 of pane-interaction-spec.md:
 * panes declare needs by ObjectRef; one shared cache (TanStack Query) holds data keyed by entity;
 * the workspace coordinates and prefetches, never fetches; large results are shared by handle.
 * The coordinator wrote this file. Implementers may ADD to it; note any signature change in docs/DECISIONS.md.
 */
import type { PGliteInterface } from "@electric-sql/pglite";
import type { QueryClient } from "@tanstack/react-query";

/** A table's name. Which tables there are is the dataset's to say (`Dataset.tables`), checked where a name enters. */
export type TableName = string;

/**
 * A database an app starts with: its tables, how to fill them, and how its names read. Each app has its own: Data
 * Studio's is GCAT's record of every orbital launch (examples/data-studio/src/data/gcat.ts), Loan review's a made-up
 * lender's book (Loan review's src/data/loan-book.ts).
 */
export interface Dataset {
  /** Its tables, in the order a catalog lists them. */
  readonly tables: readonly TableName[];
  /** Creates and fills the tables in an empty database. */
  load(db: PGliteInterface): Promise<void>;
  /** How a column's values read, by its name: money in cents, JSON. Default: as they are. */
  format?(column: string): ColumnFormat | undefined;
  /** What a row is called, when it has a name: a launch's mission. Default: its `name`, else its `title`. */
  name?(table: TableName, row: Row): string | number | null | undefined;
  /** What a record calls the rows of `table` that point at it through `column` ("Satellites it owns"). Default:
   *  "Orders by this customer", from the names. */
  related?(table: TableName, column: string): string | undefined;
}

export type Row = Record<string, string | number | null>;

/** Entity identity used for cache keys and invalidation: every row is an entity. */
export interface EntityKey {
  table: TableName;
  id: string;
} // composite PKs joined, e.g. "789:2" for order_items

export type ColumnFormat = "money" | "json";
export interface ColumnInfo {
  format?: ColumnFormat | undefined;
  name: string;
  type: string;
  nullable: boolean;
  primaryKey: boolean;
  /** The column it is a foreign key to: alone, or one part of a composite key. */
  references?: { table: TableName; column: string };
  /**
   * The table whose record this column's value is the id of: a key to that table's one-column primary key. A column
   * that is only part of a composite key (order_items' customer_id, with order_id, references an order) names no
   * record, so it has none.
   */
  linksTo?: TableName;
}
export interface TableInfo {
  name: TableName;
  /** Its primary key's columns, in the key's order: a composite key's id joins their values with ":". */
  primaryKey: string[];
  rowCount: number;
  columns: ColumnInfo[];
  referencedBy: { table: TableName; column: string }[];
}

/**
 * Rows that point at a record, one list a key: "Launches of this rocket". `where` is the key's columns and this
 * record's values, so a composite key is matched whole. What a record points at is its own key columns
 * (`ColumnInfo.linksTo`), not a list.
 */
export interface RelatedList {
  label: string;
  table: TableName;
  where: Record<string, string | number>;
  count: number;
}

/** A query run's results live in a result store by handle; grid, chart and inspector share the handle, never a copy. */
export interface ResultHandle {
  runId: string;
  sql: string;
  columns: string[];
  rowCount: number;
  ms: number;
}

export interface RowsQuery {
  /** Columns equal to these values: a relation's rows, a number typed in a filter. */
  where?: Record<string, string | number>;
  /** Columns whose text contains these, ignoring case: what someone types in a text column's filter. */
  contains?: Record<string, string>;
  orderBy?: string | undefined;
  limit?: number;
  offset?: number;
}

export interface DataApi {
  /** Starts PGlite in the browser and loads the dataset (`Dataset.load`). Idempotent. */
  ready(): Promise<void>;
  catalog(): Promise<TableInfo[]>;
  rows(table: TableName, opts: RowsQuery): Promise<{ rows: Row[]; total: number }>;
  record(table: TableName, id: string): Promise<Row | null>;
  /** The lists of rows that point at this one, each counted. */
  related(table: TableName, row: Row): Promise<RelatedList[]>;
  run(sql: string): Promise<ResultHandle>;
  resultRows(runId: string, offset: number, limit: number): Row[];
  /** Mutations write to PGlite and return the entity keys they changed, for invalidation. */
  updateRow(table: TableName, id: string, patch: Row): Promise<EntityKey[]>;
}

/** Query-key factory: every key that contains an entity can be invalidated by that entity. */
export interface Keys {
  catalog(): readonly unknown[];
  rows(table: TableName, opts: RowsQuery): readonly unknown[];
  record(table: TableName, id: string): readonly unknown[];
  related(table: TableName, id: string): readonly unknown[];
  result(runId: string): readonly unknown[];
  resultPage(runId: string, offset: number, limit: number): readonly unknown[];
}

export interface DataLayer {
  api: DataApi;
  keys: Keys;
  queryClient: QueryClient;
  /** After a mutation: invalidate every cached query that contains any of these entities (rows lists, records, related lists, result sets that include them). */
  invalidateEntities(keys: EntityKey[]): Promise<void>;
  /** Count of network-equivalent fetches (PGlite calls), for proving "no extra request" in the demo. */
  stats(): { fetches: number; cacheHits: number };
  /** How a column of that name reads, as the dataset says (`Dataset.format`): a query's result columns too. */
  format(column: string): ColumnFormat | undefined;
  /** What a row of `table` is called, as the dataset says (`Dataset.name`), or null when it has no name. */
  nameOf(table: TableName, row: Row): string | number | null;
}

/** Shared object reference used by pane consumers. */
export type { ObjectRef } from "jali-layout";
