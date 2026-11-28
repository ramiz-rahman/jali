/**
 * Bars before now, from the price model (model.ts): a day's slots gathered into bars of any size, and past days as
 * daily bars. A daily bar opens at the day before's close and closes at its own, so a year of them is one unbroken
 * line. The last few days take their highs and lows from their slots, so a 5-day chart and a month's bars agree;
 * older days have a wick each side, fixed by the day.
 */
import { RANGE_FACTS } from "../bars";
import type { Bar, Range } from "../types";
import { dayStart, SLOT_MS, SLOTS } from "./clock";
import type { SimInstrument } from "./instruments";
import { daySpread, dayVolumeOf, wickOf, type DayPath, type Model } from "./model";

/** The days back whose slots are worked out for their bars: the four a 5-day chart shows before today. */
export const SLOTTED_DAYS = RANGE_FACTS["5D"].days - 1;

/** How many past days a range shows, before today. */
export const daysShown = (range: Range) => RANGE_FACTS[range].days - 1;

/** `path`'s slots from `from` up to `upTo`, gathered `per` slots to a bar. */
export function pathBars(
  model: Model,
  inst: SimInstrument,
  day: number,
  path: DayPath,
  per: number,
  upTo = SLOTS,
  from = 0,
): Bar[] {
  const out: Bar[] = [];
  for (let s0 = from; s0 < upTo; s0 += per) {
    const s1 = Math.min(s0 + per, upTo);
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (let k = s0; k < s1; k++) {
      const [lo, hi] = model.priceRange(inst, path.lo[k]!, path.hi[k]!);
      high = Math.max(high, hi);
      low = Math.min(low, lo);
      volume += path.volume[k]!;
    }
    out.push({
      time: dayStart(day) + s0 * SLOT_MS,
      open: model.priceOf(inst, path.at[s0]!),
      close: model.priceOf(inst, path.at[s1]!),
      high,
      low,
      volume,
    });
  }
  return out;
}

/** Past days' bars, each kept once made: they never change. */
export function createDailyBars(model: Model) {
  const kept = new Map<string, Bar>();
  return function dailyBar(inst: SimInstrument, day: number, today: number): Bar {
    const slotted = day >= today - SLOTTED_DAYS;
    const key = `${inst.symbol}:${day}:${slotted ? "s" : "w"}`;
    let bar = kept.get(key);
    if (bar) return bar;
    const open = model.priceOf(inst, model.closeOf(inst, day - 1));
    const close = model.priceOf(inst, model.closeOf(inst, day));
    let high: number;
    let low: number;
    let volume: number;
    if (slotted) {
      const [whole] = pathBars(model, inst, day, model.pathOf(inst, day), SLOTS);
      ({ high, low, volume } = whole!);
    } else {
      volume = dayVolumeOf(model, inst, day);
      const [up, down] = wickOf(model.seed, inst, day, daySpread(inst));
      high = Math.max(open, close) * (1 + up);
      low = Math.min(open, close) * (1 - down);
    }
    bar = {
      time: dayStart(day),
      open,
      close,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      volume,
    };
    kept.set(key, bar);
    return bar;
  };
}
