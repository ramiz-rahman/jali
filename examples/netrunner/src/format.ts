/**
 * How the app writes numbers and counts into sentences and labels, said once: the areas (live, scans) write findings
 * and the panes write labels, and both read this.
 */

/** "1 hop", "3 hops"; `many` for a plural that isn't "s" ("entries"). */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A negative number with a true minus sign: "−67", as in "−67 dBm". */
export const minus = (n: number) => String(n).replace("-", "−");

/** Two digits, for numbering a list: "01", "12". */
export const pad2 = (n: number) => String(n).padStart(2, "0");

/** A day, in milliseconds. */
export const DAY = 86_400_000;
