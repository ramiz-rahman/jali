/**
 * The made-up economy's calendar: the data and decisions that move rates, the dollar and shares, each on its own day
 * of the month at a fixed UTC time, as real ones are. Each release has a surprise, fixed by its day: positive is
 * "hotter than expected" (yields and the dollar up, shares down). The price model (model.ts) moves at the release;
 * the news (news.ts) previews it the day before and reports it as it lands.
 */
import { SLOTS_PER_MINUTE } from "./clock";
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

interface Rule {
  kind: EventKind;
  /** Which day of which month it falls on. */
  on: (date: Date) => boolean;
  /** UTC time, hours and minutes. */
  at: [number, number];
}

const weekday = (d: Date) => d.getUTCDay();
const dateOf = (d: Date) => d.getUTCDate();

const RULES: Rule[] = [
  // The first Friday of the month.
  { kind: "jobs", on: (d) => weekday(d) === 5 && dateOf(d) <= 7, at: [13, 30] },
  // The Wednesday of the second full week.
  {
    kind: "inflation",
    on: (d) => weekday(d) === 3 && dateOf(d) >= 10 && dateOf(d) <= 16,
    at: [13, 30],
  },
  // The Thursday after it.
  {
    kind: "retail",
    on: (d) => weekday(d) === 4 && dateOf(d) >= 15 && dateOf(d) <= 21,
    at: [13, 30],
  },
  // Eight a year: the third Wednesday, in eight months of the twelve.
  {
    kind: "decision",
    on: (d) => weekday(d) === 3 && dateOf(d) >= 15 && dateOf(d) <= 21 && d.getUTCMonth() % 3 !== 1,
    at: [19, 0],
  },
  // The 10-year sale: the second Tuesday.
  {
    kind: "auction",
    on: (d) => weekday(d) === 2 && dateOf(d) >= 8 && dateOf(d) <= 14,
    at: [18, 0],
  },
];

const KIND_ID: Record<EventKind, number> = {
  jobs: 1,
  inflation: 2,
  retail: 3,
  decision: 4,
  auction: 5,
};

/** The events of `day`, in time order. */
export function eventsOn(seed: number, day: number): MarketEvent[] {
  const date = new Date(day * 86_400_000);
  return RULES.filter((r) => r.on(date)).map((r) => ({
    kind: r.kind,
    day,
    slot: (r.at[0] * 60 + r.at[1]) * SLOTS_PER_MINUTE,
    surprise: gaussAt(seed, STREAM.surprise, KIND_ID[r.kind], day),
  }));
}

/** How far a one-sigma surprise moves things: front-end yields in bp, the dollar and shares in %. */
export const IMPACT: Record<EventKind, { bp: number; usd: number; shares: number }> = {
  jobs: { bp: 8, usd: 0.45, shares: 0.6 },
  inflation: { bp: 9, usd: 0.4, shares: 0.7 },
  retail: { bp: 4, usd: 0.2, shares: 0.3 },
  decision: { bp: 7, usd: 0.35, shares: 0.5 },
  auction: { bp: 2.5, usd: 0, shares: 0 },
};

/** The next event of `kind` from `day` on, within a fortnight: for a preview. */
export function nextEvent(seed: number, day: number, kind: EventKind): MarketEvent | undefined {
  for (let d = day; d < day + 14; d++) {
    const e = eventsOn(seed, d).find((x) => x.kind === kind);
    if (e) return e;
  }
  return undefined;
}
