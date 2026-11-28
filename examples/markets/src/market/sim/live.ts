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
