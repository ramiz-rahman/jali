import { QueryClient, hashKey } from "@tanstack/react-query";
import { createDb } from "./db";
import { createResultStore } from "./result-store";
import { createCatalog } from "./catalog";
import { createDataApi } from "./entities";
import { keys } from "./keys";
import type { DataLayer, Dataset, EntityKey } from "./types";
export type * from "./types";

const key = (e: EntityKey) => `${e.table}:${e.id}`;

/**
 * A database (PGlite), filled from `dataset` when first read, behind one shared query cache. `worker`: run it in that
 * worker, which loads the dataset itself (`serveDataset`, worker.ts), so the page never waits on Postgres: start-up
 * and every query run off its thread. Without one, the database runs in the page, as tests and a small dataset do.
 */
export function createDataLayer(
  dataset: Dataset,
  { worker }: { worker?: () => Worker } = {},
): DataLayer {
  const db = createDb(dataset, worker);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  const index = new Map<string, Set<string>>();
  // A result let go (past the store's budget) stops being tracked too, and its pages are read again: a pane showing
  // one hears it was let go (UnknownRun), instead of showing rows the visit no longer has.
  const results = createResultStore({
    dropped: (runId) => {
      index.delete(hashKey(keys.result(runId)));
      void queryClient.invalidateQueries({ queryKey: keys.result(runId) });
    },
  });
  const catalog = createCatalog(db);
  const track = (queryKey: readonly unknown[], entries: EntityKey[]) =>
    index.set(hashKey(queryKey), new Set(entries.map(key)));
  const api = createDataApi(db, catalog, results, track);
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type === "removed") index.delete(event.query.queryHash);
    if (event.type === "observerAdded" && event.query.state.data !== undefined) db.hit();
  });
  return {
    api,
    keys,
    queryClient,
    async invalidateEntities(changed) {
      const ids = new Set(changed.map(key));
      const tables = new Set(changed.map((e) => e.table));
      for (const e of changed)
        for (const ref of (await catalog.info(e.table)).referencedBy) tables.add(ref.table);
      await queryClient.invalidateQueries({
        predicate: (q) =>
          (q.queryKey[0] === "rows" && tables.has(q.queryKey[1] as string)) ||
          [...(index.get(hashKey(keys.trackingKey(q.queryKey))) ?? [])].some((e) => ids.has(e)),
      });
    },
    stats: db.stats,
    format: (column) => dataset.format?.(column),
    nameOf: (table, row) =>
      (dataset.name ? dataset.name(table, row) : (row.name ?? row.title)) ?? null,
  };
}
