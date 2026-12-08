/**
 * The database the data layer reads: Postgres (PGlite) filled from a dataset, in a worker or in the page, and what it
 * counts (fetches, cache hits) for the status line's stats. The catalog and the API take this one object.
 */
import type { PGlite } from "@electric-sql/pglite";
import { workerDatabase } from "./worker";
import type { Dataset } from "./types";

/** A query: its rows and its columns' names. */
export type Call = <T extends Record<string, unknown>>(
  sql: string,
  params?: unknown[],
) => Promise<{ rows: T[]; fields: { name: string }[] }>;

export interface Db {
  dataset: Dataset;
  /** Starts the database and loads the dataset, once. */
  ready(): Promise<void>;
  call: Call;
  /** Counts an answer given from what was already read. */
  hit(): void;
  stats(): { fetches: number; cacheHits: number };
}

/**
 * `dataset` in a database. `worker`: in that worker, which loads the dataset itself (`serveDataset`, worker.ts), so the
 * page never waits on Postgres. Without one, in the page, as tests and a small dataset do; PGlite's module loads only
 * when it is first used.
 */
export function createDb(dataset: Dataset, worker?: () => Worker): Db {
  const inWorker = worker ? workerDatabase(worker()) : undefined;
  let inPage: Promise<PGlite> | undefined;
  const page = () => (inPage ??= import("@electric-sql/pglite").then(({ PGlite }) => new PGlite()));
  let fetches = 0,
    cacheHits = 0,
    init: Promise<void> | undefined;
  return {
    dataset,
    ready: () =>
      (init ??= (async () => {
        fetches++;
        await (inWorker ? inWorker.ready() : dataset.load(await page()));
      })()),
    async call<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
      fetches++;
      return inWorker ? inWorker.query<T>(sql, params) : (await page()).query<T>(sql, params);
    },
    hit: () => {
      cacheHits++;
    },
    stats: () => ({ fetches, cacheHits }),
  };
}
