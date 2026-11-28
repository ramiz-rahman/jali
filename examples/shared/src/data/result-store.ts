import type { Row, TableName } from "./types";

export interface StoredResult {
  rows: Row[];
  table?: TableName | undefined;
}
/**
 * A run id this visit has no result for. `earlier`: from an earlier visit (a link, a reload), so its result is gone;
 * `let-go`: this visit's, let go to keep memory in bounds (createResultStore).
 */
export class UnknownRun extends Error {
  constructor(
    readonly runId: string,
    readonly why: "earlier" | "let-go" = "earlier",
  ) {
    super(
      why === "let-go"
        ? "This result was let go to keep memory in bounds: run its query again."
        : "This result was from an earlier visit: results are kept only while the page is open.",
    );
    this.name = "UnknownRun";
  }
}

/** How many rows the results kept may hold between them: about four whole satellite tables. */
export const RESULT_ROWS = 100_000;

/**
 * The visit's query results, by run id. They are kept while they fit in `budget` rows; past it the oldest are let
 * go (never the newest, however large), and `dropped` hears each id, so what tracked it can let go too. A pane that
 * asks for one let go hears why (`wasLetGo`).
 */
export function createResultStore({
  budget = RESULT_ROWS,
  dropped,
}: { budget?: number; dropped?: (runId: string) => void } = {}) {
  const results = new Map<string, StoredResult>();
  const letGo = new Set<string>();
  let rows = 0;
  return {
    set(runId: string, result: StoredResult) {
      results.set(runId, result);
      rows += result.rows.length;
      for (const [id, r] of results) {
        if (rows <= budget || id === runId) break;
        results.delete(id);
        letGo.add(id);
        rows -= r.rows.length;
        dropped?.(id);
      }
    },
    get(runId: string) {
      return results.get(runId);
    },
    wasLetGo: (runId: string) => letGo.has(runId),
    /** An edit to a row of `table` (the one `is` picks), in every result read from that table that holds it. */
    patch(table: TableName, is: (row: Row) => boolean, edited: Row) {
      for (const result of results.values())
        if (result.table === table)
          result.rows = result.rows.map((row) => {
            if (!is(row)) return row;
            const changes = Object.entries(edited).filter(([f, v]) => f in row && row[f] !== v);
            return changes.length ? { ...row, ...Object.fromEntries(changes) } : row;
          });
    },
  };
}
