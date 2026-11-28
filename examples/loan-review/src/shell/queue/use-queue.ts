/** The queue's applications in order: what waits for a decision first (model/statuses.ts), then by number. */
import { useMemo } from "react";
import { MOST, useBookRows } from "../../data/hooks";
import { isWaiting, queueOrder } from "../../model/statuses";

/** The queue's applications in order, and how many wait. */
export function useQueue() {
  const apps = useBookRows("loan_applications", { orderBy: "id ASC", limit: MOST.applications });
  return useMemo(() => {
    const rows = [...(apps ?? [])].sort(queueOrder);
    return { rows, waiting: rows.filter(isWaiting).length };
  }, [apps]);
}
