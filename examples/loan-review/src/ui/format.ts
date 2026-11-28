/** How the app says amounts, percents, dates and counts, whatever they are of. Pure. The loan words build on these (model/words.ts). */

/** Whole dollars from cents: "$485,000". */
export const usd = (cents: number) =>
  `${cents < 0 ? "−" : ""}$${Math.round(Math.abs(cents) / 100).toLocaleString("en-US")}`;

/** Dollars in short: "$485K", "$1.45M". */
export function usdShort(cents: number) {
  const d = Math.abs(cents) / 100;
  const sign = cents < 0 ? "−" : "";
  if (d >= 1_000_000)
    return `${sign}$${(d / 1_000_000).toFixed(d >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, "")}M`;
  if (d >= 10_000) return `${sign}$${Math.round(d / 1000)}K`;
  return usd(cents);
}

/** A rate in percent, as lenders quote it: "7.125%", "6.75%", "7%". */
export const rate = (percent: number) => `${Number(percent.toFixed(3))}%`;

/** A ratio as a percent: "78.4%", or whole ("80%") when it is. */
export function pct(ratio: number, digits = 1) {
  const v = ratio * 100;
  return `${Number.isInteger(Math.round(v * 10) / 10) ? Math.round(v) : v.toFixed(digits)}%`;
}

/**
 * Dates, one way: an ISO date or timestamp read in UTC (as the database writes them) and said day first, as Data
 * Studio's cells say them. Anything that isn't a date is said as it came.
 */
const DATE = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** A date's day, month and year, or undefined when `v` isn't one. */
function dateParts(v: string) {
  const date = new Date(v);
  if (Number.isNaN(date.getTime())) return undefined;
  const parts = Object.fromEntries(DATE.formatToParts(date).map((part) => [part.type, part.value]));
  return { date, day: parts.day, month: parts.month, year: parts.year };
}

/** A date without its time: "4 Nov 2026". */
export function day(v: string) {
  const d = dateParts(v);
  return d ? `${d.day} ${d.month} ${d.year}` : v;
}

/** The day and month: "4 Nov". */
export function monthDay(v: string) {
  const d = dateParts(v);
  return d ? `${d.day} ${d.month}` : v;
}

/** The month and year: "Jun 2021". */
export function monthYear(v: string) {
  const d = dateParts(v);
  return d ? `${d.month} ${d.year}` : v;
}

/** A date with its time when it has one: "2 Nov 2026, 09:00". */
export function when(v: string) {
  const d = dateParts(v);
  if (!d) return v;
  return /T\d{2}:\d{2}/.test(v) ? `${day(v)}, ${TIME.format(d.date)}` : day(v);
}

/** A noun's plural, as the review makes them: "loan" is "loans". */
export const pluralOf = (one: string) => `${one}s`;

export const plural = (count: number, one: string, many = pluralOf(one)) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

/**
 * "13 loans", "1 other application", "No other applications": a count as a reader says it, in figures like every
 * other count beside it, and "No" for none. Before the count is known, the plural alone, as a heading: "Other
 * applications".
 */
export function counted(count: number | undefined, one: string, many = pluralOf(one)) {
  if (count === undefined) return `${many.charAt(0).toUpperCase()}${many.slice(1)}`;
  if (count === 0) return `No ${many}`;
  return plural(count, one, many);
}

/** Initials from a name: "Emily Carter" is "EC". */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => /^[A-Za-z]/.test(word))
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
