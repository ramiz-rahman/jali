import type { PGlite } from "@electric-sql/pglite";
import { QueryClient, hashKey } from "@tanstack/react-query";
import { workerDatabase } from "./worker";
import { createResultStore } from "./result-store";
import { createCatalog } from "./catalog";
import { createDataApi, createEntities } from "./entities";
import { keys } from "./keys";
import type { DataLayer, Dataset, EntityKey, TableName } from "./types";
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
  const inWorker = worker ? workerDatabase(worker()) : undefined;
  // In the page, PGlite's module loads only when it is first used.
  let inPage: Promise<PGlite> | undefined;
  const page = () => (inPage ??= import("@electric-sql/pglite").then(({ PGlite }) => new PGlite()));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  let fetches = 0,
    cacheHits = 0,
    init: Promise<void> | undefined;
  const index = new Map<string, Set<string>>();
  const primaryKeys = new Map<TableName, string[]>();
  // A result let go (past the store's budget) stops being tracked too, and its pages are read again: a pane showing
  // one hears it was let go (UnknownRun), instead of showing rows the visit no longer has.
  const results = createResultStore({
    dropped: (runId) => {
      index.delete(hashKey(keys.result(runId)));
      void queryClient.invalidateQueries({ queryKey: keys.result(runId) });
    },
  });
  const call = async <T extends Record<string, unknown>>(sql: string, params: unknown[] = []) => {
    fetches++;
    return inWorker ? inWorker.query<T>(sql, params) : (await page()).query<T>(sql, params);
  };
  const ready = () =>
    (init ??= (async () => {
      fetches++;
      await (inWorker ? inWorker.ready() : dataset.load(await page()));
    })());
  const { catalog, info } = createCatalog(dataset, ready, call, primaryKeys, () => {
    cacheHits++;
  });
  const { entity, entities } = createEntities(info, primaryKeys);
  const track = (queryKey: readonly unknown[], entries: EntityKey[]) =>
    index.set(hashKey(queryKey), new Set(entries.map(key)));
  const api = createDataApi({
    dataset,
    ready,
    catalog,
    info,
    call,
    primaryKeys,
    entity,
    entities,
    track,
    results,
    onCacheHit: () => {
      cacheHits++;
    },
  });
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type === "removed") index.delete(event.query.queryHash);
    if (event.type === "observerAdded" && event.query.state.data !== undefined) cacheHits++;
  });
  return {
    api,
    keys,
    queryClient,
    async invalidateEntities(changed) {
      const ids = new Set(changed.map(key));
      const tables = new Set(changed.map((e) => e.table));
      for (const e of changed)
        for (const ref of (await info(e.table)).referencedBy) tables.add(ref.table);
      await queryClient.invalidateQueries({
        predicate: (q) =>
          (q.queryKey[0] === "rows" && tables.has(q.queryKey[1] as TableName)) ||
          [...(index.get(hashKey(keys.trackingKey(q.queryKey))) ?? [])].some((e) => ids.has(e)),
      });
    },
    stats: () => ({ fetches, cacheHits }),
    format: (column) => dataset.format?.(column),
    nameOf: (table, row) =>
      (dataset.name ? dataset.name(table, row) : (row.name ?? row.title)) ?? null,
  };
}
