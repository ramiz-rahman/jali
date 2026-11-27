/**
 * What moves for one simulated instrument: how it trades (spread, trade rate, lot), today's path (model.ts) with its
 * running totals, and the slot in progress, tick by tick. Everything here is worked out from the time, so it is the
 * same in every tab and after a reload.
 */
import type { Quote, Trade } from "../types";
import type { SimInstrument } from "./instruments";
import { dailyVolume, type DayPath } from "./model";
import { createRandom, hash, type Random } from "./random";

/** A trade in a slot before it prints: the tick it lands on, its side and size. */
export interface Print {
  tick: number;
  side: "buy" | "sell";
  size: number;
}

export interface Live {
  inst: SimInstrument;
  /** Its own hash, for its draws, and a fixed number for its order book's sizes (book.ts). */
  h: number;
  key: number;
  spreadTicks: number;
  /** Trades a second, their mean size, and the size step: 10 shares, 1,000 face, 100,000 currency. */
  rate: number;
  size: number;
  lot: number;

  /** Today, and its slots with their running totals before each slot: volume, turnover, highest and lowest price. */
  day: number;
  path: DayPath;
  cum: { volume: Float64Array; turnover: Float64Array; high: Float64Array; low: Float64Array };

  /** The slot in progress: its levels tick by tick, its prints, and what has printed of them. */
  slot: number;
  micro: Float64Array;
  prints: Print[];
  printed: number;
  slotVolume: number;
  slotTurnover: number;
  slotHigh: number;
  slotLow: number;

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
  /** Set during a tick: the price changed; a trade printed. */
  moved: boolean;
  traded: boolean;
}

export const round = (x: number, decimals: number) => Number(x.toFixed(decimals));

/** How a class trades: its spread in ticks, trades a second, and its lot. */
function trading(inst: SimInstrument, own: Random): { spread: number; rate: number; lot: number } {
  switch (inst.assetClass) {
    case "equity": {
      // The larger the company, the tighter and busier its market: the largest trade a cent wide.
      const thin = 1 - Math.min(1, inst.shares / 2e9);
      const spread = 1 + Math.round(thin * 3 + own.next() * thin * 2);
      return { spread, rate: 0.6 + (1 - thin) * 2.2, lot: 10 };
    }
    case "govt":
      return { spread: 4 + Math.round(inst.maturity / 4), rate: 0.5, lot: 1_000 };
    case "corp":
      return { spread: 30, rate: 0.12, lot: 1_000 };
    case "fx":
      return { spread: 6 + own.int(0, 6), rate: 2.5, lot: 100_000 };
    case "index":
      return { spread: 0, rate: 0, lot: 1 };
  }
}

/** An instrument's live state, before its day is set (index.ts `setDay`). */
export function createLive(inst: SimInstrument): Live {
  const h = hash(inst.symbol);
  const { spread, rate, lot } = trading(inst, createRandom(h));
  const empty = new Float64Array(0);
  return {
    inst,
    h,
    key: hash(inst.symbol),
    spreadTicks: spread,
    rate,
    lot,
    size: rate && inst.assetClass !== "index" ? dailyVolume(inst) / 86_400 / rate : 0,
    day: Number.NaN,
    path: { at: empty, hi: empty, lo: empty, volume: empty },
    cum: { volume: empty, turnover: empty, high: empty, low: empty },
    slot: -1,
    micro: empty,
    prints: [],
    printed: 0,
    slotVolume: 0,
    slotTurnover: 0,
    slotHigh: -Infinity,
    slotLow: Infinity,
    mid: 0,
    bid: 0,
    ask: 0,
    bidSize: 0,
    askSize: 0,
    last: 0,
    tickDir: 0,
    trades: null,
    quote: null,
    moved: true,
    traded: false,
  };
}
