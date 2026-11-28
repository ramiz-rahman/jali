/** The queue's applications in order: what waits for a decision first (model/statuses.ts), then by number. */
import { useMemo } from "react";
import { MOST, useEachBookRow } from "../../data/hooks";
import { isWaiting, queueOrder } from "../../model/statuses";

/**
 * The queue's applications in order, how many wait, and why any the review can't read are left out: one application
 * it doesn't know (a status or program from a newer book) doesn't empty the queue.
 */
export function useQueue() {
  const { read, unread } = useEachBookRow("loan_applications", {
    orderBy: "id ASC",
    limit: MOST.applications,
  });
  return useMemo(() => {
    const rows = [...(read ?? [])].sort(queueOrder);
    return { rows, waiting: rows.filter(isWaiting).length, unread };
  }, [read, unread]);
}
