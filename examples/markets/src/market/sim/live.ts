/**
 * What moves for one simulated instrument: how it trades (spread, trade rate, lot), today's path (model.ts) with its
 * running totals, and the slot in progress, tick by tick. Everything here is worked out from the time, so it is the
 * same in every tab and after a reload.
 */
import type { Quote, Trade } from "../types";
import type { SimInstrument } from "./instruments";
import { dailyVolume, dynamicsOf, type Trading } from "./dynamics";
import type { DayPath } from "./model";
import { createRandom, hash } from "./random";

/** A trade in a slot before it prints: the tick it lands on, its side and size. */
export interface Print {
  tick: number;
  side: "buy" | "sell";
  size: number;
}

/** The slot in progress: its levels tick by tick, its prints and how many have printed, and its totals so far. */
export interface Slot {
  /** Which slot of the day: -1 before the day's first. */
  k: number;
  micro: Float64Array;
  prints: Print[];
  printed: number;
  volume: number;
  turnover: number;
  /** Its highest and lowest price so far. */
  high: number;
  low: number;
}

/** Slot `k` before its first tick: nothing printed or traded yet. */
export const newSlot = (
  k: number,
  micro: Float64Array = new Float64Array(0),
  prints: Print[] = [],
): Slot => ({
  k,
  micro,
  prints,
  printed: 0,
  volume: 0,
  turnover: 0,
  high: -Infinity,
  low: Infinity,
});

export interface Live {
  inst: SimInstrument;
  /** Its own hash: its draws' stream, and its order book's sizes (book.ts). */
  h: number;
  spreadTicks: number;
  /** Trades a second, their mean size, and the size step: 10 shares, 1,000 face, 100,000 currency. */
  rate: number;
  size: number;
  lot: number;
  /** Its last price is its mid, not its last trade's (a currency). */
  lastIsMid: boolean;

  /** Today's slots, with their running totals before each slot: volume, turnover, highest and lowest price. */
  path: DayPath;
  cum: { volume: Float64Array; turnover: Float64Array; high: Float64Array; low: Float64Array };

  slot: Slot;

  /** What shows: the level (a bond's yield), the touch, the last price, recent trades. */
  mid: number;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  last: number;
  tickDir: 1 | -1 | 0;
  /** Newest first, once a tape is asked for (`null` until then). */
  trades: Trade[] | null;
  quote: Quote | null;
}

export const round = (x: number, decimals: number) => Number(x.toFixed(decimals));

/** Slot `k`'s volume in whole lots: what its prints add up to (slot.ts) and what the day's totals count (today.ts). */
export const slotLots = (l: Live, k: number) => Math.round(l.path.volume[k]! / l.lot);

/** `total` shared out by `weights`, in whole parts that add up to it: each its floor, then the largest remainders. */
export function shareOut(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map(Math.floor);
  let left = total - parts.reduce((s, p) => s + p, 0);
  const byRemainder = exact
    .map((x, i) => [x - Math.floor(x), i] as const)
    .sort((a, b) => b[0] - a[0]);
  for (const [, i] of byRemainder) {
    if (left-- <= 0) break;
    parts[i]!++;
  }
  return parts;
}

/** How it trades, and its mean trade's size; an index doesn't trade. */
function tradingOf(inst: SimInstrument, h: number): Trading & { size: number } {
  if (inst.assetClass === "index") return { spread: 0, rate: 0, lot: 1, size: 0 };
  // How it trades is the instrument's own, the same for every seed: a stream of its hash alone.
  const t = dynamicsOf(inst).trading(inst, createRandom(h));
  return { ...t, size: t.rate ? dailyVolume(inst) / 86_400 / t.rate : 0 };
}

/** An instrument's live state, before its day is set (index.ts `setDay`). */
export function createLive(inst: SimInstrument): Live {
  const h = hash(inst.symbol);
  const { spread, rate, lot, size } = tradingOf(inst, h);
  const empty = new Float64Array(0);
  return {
    inst,
    h,
    spreadTicks: spread,
    rate,
    lot,
    size,
    lastIsMid: inst.assetClass !== "index" && !!dynamicsOf(inst).lastIsMid,
    path: { at: empty, hi: empty, lo: empty, volume: empty },
    cum: { volume: empty, turnover: empty, high: empty, low: empty },
    slot: newSlot(-1),
    mid: 0,
    bid: 0,
    ask: 0,
    bidSize: 0,
    askSize: 0,
    last: 0,
    tickDir: 0,
    trades: null,
    quote: null,
  };
}
