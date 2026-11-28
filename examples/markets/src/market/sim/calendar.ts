/**
 * The made-up economy's calendar: the data and decisions that move rates, the dollar and shares, each on its own day
 * of the month at a fixed UTC time, as real ones are. Each release has a surprise, fixed by its day: positive is
 * "hotter than expected" (yields and the dollar up, shares down). The price model (model.ts) moves at the release;
 * the news (news.ts) previews it and reports it as it lands.
 *
 * Each kind of release is one row of RELEASES: when it falls, what it moves, and how the news names it.
 */
import { DAY_MS } from "../bars";
import { SLOTS_PER_MINUTE } from "./clock";
import { BENCHMARKS } from "./instruments";
import { gaussAt, STREAM } from "./random";

export type EventKind = "jobs" | "inflation" | "retail" | "decision" | "auction";

export interface MarketEvent {
  kind: EventKind;
  day: number;
  /** The slot it lands in. */
  slot: number;
  /** In standard deviations: positive is hotter than expected. */
  surprise: number;
}

/** The headline a release's result gets: hotter than expected, cooler, or as forecast. */
interface Result {
  hot: string;
  cool: string;
  flat: string;
  /** How far from forecast, in standard deviations, is news: 0.3 unless it says. */
  threshold?: number;
}

interface Release {
  /** Its draws' id: a release's surprise is its own. */
  id: number;
  /** Which day of which month it falls on. */
  on: (date: Date) => boolean;
  /** UTC time, hours and minutes. */
  at: [number, number];
  /** How far a one-sigma surprise moves things: front-end yields in bp, the dollar and shares in %. */
  impact: { bp: number; usd: number; shares: number };
  /** In a headline: "Traders look to today's jobs report". */
  name: string;
  /** The preview's second sentence: what is expected. */
  watch: string;
  /** Previewed the afternoon before, as well as that morning. */
  previewDayBefore?: true;
  /** What its headlines are about. */
  symbols: string[];
  /** The yield its result reports: the two-year, or the ten-year. */
  reports: { symbol: string; name: string };
  result: Result;
}

const weekday = (d: Date) => d.getUTCDay();
const dateOf = (d: Date) => d.getUTCDate();

const { twoYear, tenYear, dollar } = BENCHMARKS;
const RATES_AND_DOLLAR = [twoYear, tenYear, dollar];
const TWO_YEAR = { symbol: twoYear, name: "two-year" };

export const RELEASES: Record<EventKind, Release> = {
  jobs: {
    id: 1,
    // The first Friday of the month.
    on: (d) => weekday(d) === 5 && dateOf(d) <= 7,
    at: [13, 30],
    impact: { bp: 8, usd: 0.45, shares: 0.6 },
    name: "jobs report",
    watch: "Economists expect hiring to hold steady; the two-year yield is the one to watch.",
    previewDayBefore: true,
    symbols: RATES_AND_DOLLAR,
    reports: TWO_YEAR,
    result: {
      hot: "Hiring beats forecasts; yields jump",
      cool: "Hiring slows more than expected; yields fall",
      flat: "Hiring in line with forecasts",
    },
  },
  inflation: {
    id: 2,
    // The Wednesday of the second full week.
    on: (d) => weekday(d) === 3 && dateOf(d) >= 10 && dateOf(d) <= 16,
    at: [13, 30],
    impact: { bp: 9, usd: 0.4, shares: 0.7 },
    name: "inflation figures",
    watch: "Economists expect the core rate to ease by a tenth.",
    previewDayBefore: true,
    symbols: RATES_AND_DOLLAR,
    reports: TWO_YEAR,
    result: {
      hot: "Inflation runs hotter than forecast",
      cool: "Inflation cools more than expected",
      flat: "Inflation in line with forecasts",
    },
  },
  retail: {
    id: 3,
    // The Thursday after it.
    on: (d) => weekday(d) === 4 && dateOf(d) >= 15 && dateOf(d) <= 21,
    at: [13, 30],
    impact: { bp: 4, usd: 0.2, shares: 0.3 },
    name: "retail sales figures",
    watch: "Spending is expected to have risen modestly.",
    symbols: RATES_AND_DOLLAR,
    reports: TWO_YEAR,
    result: {
      hot: "Retail sales beat forecasts",
      cool: "Retail sales fall short of forecasts",
      flat: "Retail sales in line with forecasts",
    },
  },
  decision: {
    id: 4,
    // Eight a year: the third Wednesday, in eight months of the twelve.
    on: (d) => weekday(d) === 3 && dateOf(d) >= 15 && dateOf(d) <= 21 && d.getUTCMonth() % 3 !== 1,
    at: [19, 0],
    impact: { bp: 7, usd: 0.35, shares: 0.5 },
    name: "central bank's rate decision",
    watch: "No change is expected; traders will read the statement for the next move.",
    previewDayBefore: true,
    symbols: RATES_AND_DOLLAR,
    reports: TWO_YEAR,
    result: {
      hot: "Central bank holds rates, but warns it could raise them again",
      cool: "Central bank cuts rates by a quarter point",
      flat: "Central bank holds rates, as expected",
      threshold: 0.6,
    },
  },
  auction: {
    id: 5,
    // The 10-year sale: the second Tuesday.
    on: (d) => weekday(d) === 2 && dateOf(d) >= 8 && dateOf(d) <= 14,
    at: [18, 0],
    impact: { bp: 2.5, usd: 0, shares: 0 },
    name: "ten-year auction",
    watch: "Dealers expect solid demand for the sale.",
    symbols: [tenYear],
    reports: { symbol: tenYear, name: "ten-year" },
    result: {
      hot: "Weak demand at the ten-year auction lifts yields",
      cool: "Strong demand at the ten-year auction",
      flat: "Ten-year auction draws average demand",
    },
  },
};

/** Every kind, in the table's order: a day's events come in it. */
export const KINDS = Object.keys(RELEASES) as EventKind[];

/** The events of `day`, in time order. */
export function eventsOn(seed: number, day: number): MarketEvent[] {
  const date = new Date(day * DAY_MS);
  return KINDS.filter((kind) => RELEASES[kind].on(date)).map((kind) => {
    const { at, id } = RELEASES[kind];
    return {
      kind,
      day,
      slot: (at[0] * 60 + at[1]) * SLOTS_PER_MINUTE,
      surprise: gaussAt(seed, STREAM.surprise, id, day),
    };
  });
}

/** The next event of `kind` from `day` on, within a fortnight: for a preview. */
export function nextEvent(seed: number, day: number, kind: EventKind): MarketEvent | undefined {
  for (let d = day; d < day + 14; d++) {
    const e = eventsOn(seed, d).find((x) => x.kind === kind);
    if (e) return e;
  }
  return undefined;
}
