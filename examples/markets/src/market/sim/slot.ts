/**
 * One slot of one instrument's day, worked out from the slot alone: its levels tick by tick, its trades and the
 * touch they print at. A slot in progress and a finished one are the same function of the time, so a tape filled
 * after a jump holds the trades a tab ticking through them printed.
 */
import type { Trade } from "../types";
import { dayStart, SLOT_MS, SLOTS } from "./clock";
import { round, shareOut, slotLots, type Live, type Print } from "./live";
import { SHAPE, type Model } from "./model";
import { createRandom, seedOf, STREAM } from "./random";

/** The market a slot is in: its seed and day, and how many ticks a slot has, each `tickMs` long. */
export interface SlotContext {
  seed: number;
  day: number;
  ticks: number;
  tickMs: number;
  model: Model;
}

/** How far back a tape is filled when first asked for, and a jump looks for its last trade. */
export const TAPE_SLOTS = 40;

const priceOf = (ctx: SlotContext, l: Live, level: number) => ctx.model.priceOf(l.inst, level);

/** Slot `k`'s levels, tick by tick: from its start to its end, wandering inside its range. */
export function microOf(ctx: SlotContext, l: Live, k: number): Float64Array {
  const { ticks } = ctx;
  const { at, hi, lo } = l.path;
  const a = at[k]!;
  const b = at[k + 1]!;
  const r = createRandom(seedOf(ctx.seed, STREAM.micro, l.h, ctx.day, k));
  const sd = (ctx.model.slotVol(l.inst, k, a) / Math.sqrt(ticks)) * 0.8;
  const walk = new Float64Array(ticks + 1);
  for (let j = 1; j <= ticks; j++) walk[j] = walk[j - 1]! + sd * r.gauss();
  const micro = new Float64Array(ticks + 1);
  for (let j = 0; j <= ticks; j++) {
    const x = a + ((b - a) * j) / ticks + walk[j]! - (walk[ticks]! * j) / ticks;
    micro[j] = Math.min(hi[k]!, Math.max(lo[k]!, x));
  }
  return micro;
}

/** Slot `k`'s trades: how many as busy as the hour is, sizes adding up to its volume, leaning with its move. */
export function printsOf(ctx: SlotContext, l: Live, k: number): Print[] {
  if (!l.rate) return [];
  const r = createRandom(seedOf(ctx.seed, STREAM.prints, l.h, ctx.day, k));
  // Every print at least one lot, and the slot's prints adding up to its volume in whole lots (#68): at most one
  // print per lot, and the lots past one each shared out by the prints' weights.
  const lots = slotLots(l, k);
  const n = Math.min(80, lots, r.poisson(l.rate * SHAPE[k]! * (SLOT_MS / 1000)));
  if (!n) return [];
  const weights = Array.from({ length: n }, () => Math.exp(0.9 * r.gauss() - 0.4));
  const extra = shareOut(lots - n, weights);
  const { at } = l.path;
  const rise = priceOf(ctx, l, at[k + 1]!) - priceOf(ctx, l, at[k]!);
  const lean = Math.max(-0.3, Math.min(0.3, rise / (priceOf(ctx, l, at[k]!) * 0.0004 + 1e-12)));
  const ticks = Array.from({ length: n }, () => r.int(0, ctx.ticks - 1)).sort((a, b) => a - b);
  return ticks.map((tick, i) => ({
    tick,
    side: r.next() < 0.5 + lean ? "buy" : "sell",
    size: (1 + extra[i]!) * l.lot,
  }));
}

/** The touch at tick `j` of a slot whose levels, tick by tick, are `micro`. */
export function touchAt(
  ctx: SlotContext,
  l: Live,
  micro: Float64Array,
  j: number,
): [number, number] {
  const { inst } = l;
  const p = priceOf(ctx, l, micro[j]!);
  const spread = l.spreadTicks * inst.tick;
  const bid = round(Math.floor((p - spread / 2) / inst.tick + 1e-6) * inst.tick, inst.decimals);
  return [bid, round(bid + spread, inst.decimals)];
}

/** The `i`th print of slot `k`, as a trade at `price`. */
const tradeOf = (
  ctx: SlotContext,
  l: Live,
  k: number,
  i: number,
  p: Print,
  price: number,
): Trade => ({
  id: (ctx.day * SLOTS + k) * 128 + i,
  symbol: l.inst.symbol,
  price,
  size: p.size,
  side: p.side,
  time: dayStart(ctx.day) + k * SLOT_MS + p.tick * ctx.tickMs,
});

/** A print's trade, at the side of the touch it crossed to. */
export function printed(
  ctx: SlotContext,
  l: Live,
  micro: Float64Array,
  k: number,
  i: number,
  p: Print,
): Trade {
  const [bid, ask] = touchAt(ctx, l, micro, p.tick);
  return tradeOf(ctx, l, k, i, p, p.side === "buy" ? ask : bid);
}

/** Slot `k`'s trades once it has finished, at the prices they printed at. */
export function tradesOf(ctx: SlotContext, l: Live, k: number): Trade[] {
  const micro = microOf(ctx, l, k);
  return printsOf(ctx, l, k).map((p, i) => printed(ctx, l, micro, k, i, p));
}

/** The last trade before slot `k`, for its last price after a jump. */
export function lastBefore(ctx: SlotContext, l: Live, k: number): number | undefined {
  for (let s = k - 1; s >= Math.max(0, k - TAPE_SLOTS); s--) {
    const t = tradesOf(ctx, l, s);
    if (t.length) return t[t.length - 1]!.price;
  }
  return undefined;
}
