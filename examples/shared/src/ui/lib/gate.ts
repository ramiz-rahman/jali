/** A read as a pane gates on it: its data, and whether it is loading or failed (TanStack Query's, or Loan review's). */
export interface Gateable<T = unknown> {
  data: T | undefined;
  isLoading?: boolean | undefined;
  isPending?: boolean | undefined;
  isError?: boolean | undefined;
  error?: unknown;
  isFetching?: boolean | undefined;
}

/** Loading, with nothing to show yet: a read that refetches keeps showing what it has. */
export const isLoading = (q: Gateable) => !!(q.isLoading ?? q.isPending) && q.data === undefined;

/** A failed read's words. */
export const errorText = (q: { error?: unknown }) =>
  q.error ? (q.error instanceof Error ? q.error.message : String(q.error)) : null;
