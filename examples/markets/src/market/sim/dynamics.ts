/**
 * How each simulated class moves, in one table: the price model (model.ts) and each instrument's live state (live.ts)
 * ask its row rather than testing the class. A new simulated class is a new row here.
 *
 * A level is a price, except a bond's, which is its yield in %: a price moves by multiplying (log returns), a yield by
 * adding. An index has no row: it is its members (model.ts `indexLevel`).
 */
import type { Bond, Equity, Fx } from "../types";
import { RELEASES, type MarketEvent } from "./calendar";
import { SLOTS, YEAR_DAYS } from "./clock";
import { annualVolOf, yieldVolBpOf, type Member, type SimInstrument } from "./instruments";
import { gaussAt, hash, noise, STREAM, type Random } from "./random";

/** How a level moves. */
interface Scale {
  /** `level` moved by `move`. */
  apply(level: number, move: number): number;
  /** `level` before `move`: a close walked back a day. */
  undo(level: number, move: number): number;
  /** The move from `from` to `to`. */
  diff(to: number, from: number): number;
  /** A move of `move` in level units, at `level`: a price's is in proportion to it. */
  size(move: number, level: number): number;
}

const LOG: Scale = {
  apply: (level, move) => level * Math.exp(move),
  undo: (level, move) => level / Math.exp(move),
  diff: (to, from) => Math.log(to / from),
  size: (move, level) => move * level,
};
const ADD: Scale = {
  apply: (level, move) => level + move,
  undo: (level, move) => level - move,
  diff: (to, from) => to - from,
  size: (move) => move,
};

/** The draws a day's move is made of: two the market shares, and the instrument's own. */
interface Factors {
  /** The day's two shared draws: a share's market and sector, a bond's level and slope of the curve, a pair's dollar. */
  day(seed: number, day: number): [number, number];
  /** The ids of the same two, slot by slot (model.ts `shared`). */
  slots: [number, number];
  /** How much of a move each is, the instrument's own draw last. */
  betas: [number, number, number];
}

/** How a class trades: its spread in ticks, trades a second, and its lot. */
export interface Trading {
  spread: number;
  rate: number;
  lot: number;
}

interface Dynamics<I extends Member> {
  scale: Scale;
  /** Its level on the anchor day: a price, or a bond's yield. */
  anchor(inst: I): number;
  /** A day's volatility, in the scale's units: of the log price, or of the yield in %. */
  sd(inst: I): number;
  factors(inst: I): Factors;
  /** The day's move beyond its factors, `move`: a share's drift and its news. */
  trend?(seed: number, inst: I, day: number, move: number): number;
  /** What a release moves: a share's log price, a bond's yield in %, a pair's log rate. */
  eventMove(inst: I, e: MarketEvent): number;
  /** Typical daily volume, in the units it trades in; `own` is its own draw, 0.6 to 1.4. */
  dailyVolume(inst: I, own: number): number;
  trading(inst: I, own: Random): Trading;
  /** A level's daily volatility, in price terms: for a past day's wick. */
  daySpread(inst: I): number;
  /** Its last price is its mid: a currency has no single exchange price. */
  lastIsMid?: true;
}

/** How much of a share's move is the market's, its sector's and its own: shares in one sector move together more. */
const BETA = { market: 0.55, sector: 0.4, own: Math.sqrt(1 - 0.55 ** 2 - 0.4 ** 2) };
/** A share's drift: about 5% a year. */
const DRIFT = 0.05 / YEAR_DAYS;
/** A share's chance of a news day: across 40 shares, two or three a day. */
const NEWS_DAY = 0.06;

/** A share's or a currency's daily volatility, from its annual one. */
const dayVol = (vol: number) => vol / Math.sqrt(YEAR_DAYS);
/** An index's: its members move it, but a past day's wick and a slot's wander need one. */
export const INDEX_SD = dayVol(0.18);
/** A bond's daily yield move in %: its table's figure is in bp a trading day, spread here over every day. */
const yieldDay = (b: Bond) => (yieldVolBpOf(b) * Math.sqrt(252 / YEAR_DAYS)) / 100;
/** Where a bond sits on the curve, for the slope: −1 at the front, +1 at the long end. */
const slopeOf = (maturity: number) =>
  Math.max(-1, Math.min(1, Math.log(maturity / 5) / Math.log(6)));
/** How much of a release reaches a bond: the front end most. */
const frontOf = (maturity: number) => 1 / (1 + 0.06 * Math.max(0, maturity - 2));

/** The dollar's side of a pair: 1 when it is the currency bought (USD/JPY), -1 when it is the price (EUR/USD). */
export const dollarSide = (fx: Fx): 1 | -1 => (fx.base === "USD" ? 1 : -1);

/** A share's news day: when its news lands (between 07:00 and 21:00 UTC), and the jump in its log price. */
export interface NewsDay {
  slot: number;
  size: number;
}

/** A share's news day, if `day` is one. */
export function newsDayOf(seed: number, inst: SimInstrument, day: number): NewsDay | undefined {
  if (inst.assetClass !== "equity") return undefined;
  const h = hash(inst.symbol);
  if (noise(seed, STREAM.news, h, day) >= NEWS_DAY) return undefined;
  const size = 0.015 + 0.022 * Math.abs(gaussAt(seed, STREAM.newsSize, h, day));
  const up = noise(seed, STREAM.newsSide, h, day) < 0.52;
  const slot = Math.floor((7 / 24 + noise(seed, STREAM.newsAt, h, day) * (14 / 24)) * SLOTS);
  return { slot, size: up ? size : -size };
}

/** What a share and a pair share: a price, with an annual volatility. */
const priced: Pick<Dynamics<Equity | Fx>, "scale" | "anchor" | "sd" | "daySpread"> = {
  scale: LOG,
  anchor: (inst) => inst.prevClose,
  sd: (inst) => dayVol(annualVolOf(inst)),
  daySpread: (inst) => dayVol(annualVolOf(inst)),
};

const equity: Dynamics<Equity> = {
  ...priced,
  factors: (inst) => ({
    day: (seed, day) => [
      gaussAt(seed, STREAM.market, day),
      gaussAt(seed, STREAM.sector, hash(inst.sector), day),
    ],
    slots: [1, 100 + (hash(inst.sector) % 997)],
    betas: [BETA.market, BETA.sector, BETA.own],
  }),
  trend: (seed, inst, day, move) => move + DRIFT + (newsDayOf(seed, inst, day)?.size ?? 0),
  eventMove: (_, e) => (-e.surprise * RELEASES[e.kind].impact.shares) / 100,
  // About 0.4% of the shares change hands a day.
  dailyVolume: (inst, own) => inst.shares * 0.004 * own,
  trading(inst, own) {
    // The larger the company, the tighter and busier its market: the largest trade a cent wide.
    const thin = 1 - Math.min(1, inst.shares / 2e9);
    const spread = 1 + Math.round(thin * 3 + own.next() * thin * 2);
    return { spread, rate: 0.6 + (1 - thin) * 2.2, lot: 10 };
  },
};

/** What a government's and a company's bond share: a yield on the curve. */
const bond: Omit<Dynamics<Bond>, "dailyVolume" | "trading"> = {
  scale: ADD,
  anchor: (inst) => inst.prevYield,
  sd: yieldDay,
  factors: (inst) => ({
    day: (seed, day) => [gaussAt(seed, STREAM.level, day), gaussAt(seed, STREAM.slope, day)],
    slots: [2, 3],
    betas: [0.8, 0.4 * slopeOf(inst.maturity), 0.45],
  }),
  eventMove(inst, e) {
    // An auction moves the ten-year most; the rest, the front end.
    const reach =
      e.kind === "auction" ? Math.exp(-(((inst.maturity - 10) / 8) ** 2)) : frontOf(inst.maturity);
    return (e.surprise * RELEASES[e.kind].impact.bp * reach) / 100;
  },
  // A yield's move times roughly its duration.
  daySpread: (inst) => (Math.min(inst.maturity * 0.85, 18) * yieldDay(inst)) / 100,
};

/** The ten-year trades most, then the two-year: face value. */
const GOVT_VOLUME: Record<string, number> = {
  GOV3M: 4e9,
  GOV2Y: 6e9,
  GOV5Y: 5e9,
  GOV10Y: 8e9,
  GOV30Y: 2.5e9,
};
/** The busiest pairs trade most: in the base currency. */
const FX_VOLUME: Record<string, number> = {
  EURUSD: 1.2e10,
  USDJPY: 9e9,
  GBPUSD: 6e9,
  AUDUSD: 4e9,
  USDCAD: 3.5e9,
  USDCHF: 2.5e9,
};

const govt: Dynamics<Bond> = {
  ...bond,
  dailyVolume: (inst, own) => (GOVT_VOLUME[inst.symbol] ?? 4e9) * (0.85 + 0.3 * own),
  trading: (inst) => ({ spread: 4 + Math.round(inst.maturity / 4), rate: 0.5, lot: 1_000 }),
};

const corp: Dynamics<Bond> = {
  ...bond,
  dailyVolume: (_, own) => 1.5e8 * own,
  trading: () => ({ spread: 30, rate: 0.12, lot: 1_000 }),
};

const fx: Dynamics<Fx> = {
  ...priced,
  // The dollar alone: a pair has no second shared draw.
  factors: (inst) => ({
    day: (seed, day) => [gaussAt(seed, STREAM.dollar, day), 0],
    slots: [4, 4],
    betas: [0.6 * dollarSide(inst), 0, 0.8],
  }),
  eventMove: (inst, e) => (dollarSide(inst) * e.surprise * RELEASES[e.kind].impact.usd) / 100,
  dailyVolume: (inst, own) => (FX_VOLUME[inst.symbol] ?? 3e9) * (0.85 + 0.3 * own),
  trading: (_, own) => ({ spread: 6 + own.int(0, 6), rate: 2.5, lot: 100_000 }),
  lastIsMid: true,
};

const DYNAMICS: {
  equity: Dynamics<Equity>;
  govt: Dynamics<Bond>;
  corp: Dynamics<Bond>;
  fx: Dynamics<Fx>;
} = { equity, govt, corp, fx };

/** `inst`'s class's row. */
export const dynamicsOf = <I extends Member>(inst: I): Dynamics<I> =>
  DYNAMICS[inst.assetClass] as unknown as Dynamics<I>;

/** Typical daily volume, in the units the instrument trades in. */
export const dailyVolume = (inst: Member): number =>
  dynamicsOf(inst).dailyVolume(inst, 0.6 + 0.8 * noise(STREAM.turnover, hash(inst.symbol)));
