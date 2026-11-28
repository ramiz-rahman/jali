/**
 * The checks for what each pane keeps (`usePaneState`'s `parse`) that `@jali-examples/shared/store` doesn't have.
 * What comes back was written by an earlier version of the app, another tab or a hand edit, so a value that fails
 * gives the pane's default instead.
 */

/** A `parse` for a cursor on an id: a string, or `null` for none. */
export const idOrNull = (v: unknown): string | null | undefined =>
  v === null || typeof v === "string" ? v : undefined;
