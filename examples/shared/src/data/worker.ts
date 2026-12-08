// A worker's postMessage (and a Worker's) takes no target origin: the rule is for a window's.
// oxlint-disable unicorn/require-post-message-target-origin
/**
 * The database in a worker. Postgres (PGlite) compiles about 9 MB of WebAssembly and starts a cluster before it
 * answers, and a dataset as large as GCAT then copies tens of thousands of rows in: on the page's thread, that held
 * every click and frame for half a second and more. In a worker, the page draws and answers at once, and a query
 * waits for the data instead.
 *
 * The app's worker module calls `serveDataset(dataset)`; the page passes the worker to `createDataLayer(dataset,
 * { worker })`, which asks it for each query here (`workerDatabase`). One database a page, as without a worker:
 * nothing is shared between tabs.
 */
import type { Dataset } from "./types";

/** What the page asks: a query, or whether the data is in. */
type Ask = { id: number; sql: string; params: unknown[] } | { id: number; ready: true };
/** What the worker answers: a query's rows and columns, or the error Postgres gave, by its words. */
type Answer =
  | { id: number; rows: Record<string, unknown>[]; fields: { name: string; dataTypeID: number }[] }
  | { id: number; ok: true }
  | { id: number; error: { message: string; [k: string]: unknown } };

export interface WorkerResults<T> {
  rows: T[];
  fields: { name: string; dataTypeID: number }[];
}

/** In the worker: start Postgres, load `dataset`, and answer the page's queries, each once the data is in. */
export function serveDataset(dataset: Dataset) {
  const scope = self as unknown as {
    location?: { origin?: string };
    onmessage: ((e: MessageEvent<Ask>) => void) | null;
    postMessage(a: Answer): void;
  };
  const db = (async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const pg = new PGlite();
    await dataset.load(pg);
    return pg;
  })();
  const answer = async (ask: Ask) => {
    try {
      const pg = await db;
      if ("ready" in ask) return scope.postMessage({ id: ask.id, ok: true });
      const r = await pg.query<Record<string, unknown>>(ask.sql, ask.params);
      scope.postMessage({ id: ask.id, rows: r.rows, fields: r.fields });
    } catch (e) {
      // An error crosses as its words and its Postgres fields (code, position, detail…), not as an Error object.
      const err = e as Error & Record<string, unknown>;
      const fields = Object.fromEntries(
        Object.entries(err).filter(([, v]) => ["string", "number"].includes(typeof v)),
      );
      scope.postMessage({ id: ask.id, error: { ...fields, message: err.message ?? String(e) } });
    }
  };
  // Every failure is answered inside `answer`, so nothing is left for the handler to catch.
  scope.onmessage = (e) => {
    if (e.origin && e.origin !== scope.location?.origin) return;
    void answer(e.data);
  };
}

/** On the page: the worker's database, as the data layer calls it. */
export function workerDatabase(worker: Worker) {
  let next = 0;
  const waiting = new Map<number, (a: Answer) => void>();
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  const ask = (a: Omit<Ask, "id"> & Record<string, unknown>) =>
    new Promise<Answer>((answer) => {
      const id = ++next;
      waiting.set(id, answer);
      worker.postMessage({ ...a, id });
    });
  const settle = (a: Answer) => {
    if ("error" in a) {
      const { message, ...rest } = a.error;
      throw Object.assign(new Error(message), rest);
    }
    return a;
  };
  return {
    /** Resolves once the dataset is loaded. */
    ready: async () => void settle(await ask({ ready: true })),
    async query<T>(sql: string, params: unknown[] = []): Promise<WorkerResults<T>> {
      const a = settle(await ask({ sql, params }));
      return a as unknown as WorkerResults<T>;
    },
  };
}
