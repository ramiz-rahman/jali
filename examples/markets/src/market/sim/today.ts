/**
 * Today as the charts and the quote see it: the running totals before each slot, and the bars of a range up to the
 * tick in progress. Today's whole minutes are kept as they finish: they never change.
 */
import { aggregate, MINUTE } from "../bars";
import type { Bar, Quote, Range } from "../types";
import { dayStart, SLOT_MS, SLOTS, SLOTS_PER_MINUTE } from "./clock";
import { createDailyBars, DAYS_SHOWN, pathBars, SLOTTED_DAYS } from "./history";
import type { Live } from "./live";
import type { Model } from "./model";

/** Before each slot of today: the day's volume, turnover, and highest and lowest price so far. */
export function totalsOf(model: Model, l: Live): Live["cum"] {
  const { at, hi, lo, volume } = l.path;
  const price = (level: number) => model.priceOf(l.inst, level);
  const cum = {
    volume: new Float64Array(SLOTS + 1),
    turnover: new Float64Array(SLOTS + 1),
    high: new Float64Array(SLOTS + 1),
    low: new Float64Array(SLOTS + 1),
  };
  const open = price(at[0]!);
  cum.high[0] = open;
  cum.low[0] = open;
  for (let k = 0; k < SLOTS; k++) {
    const [low, high] = model.priceRange(l.inst, lo[k]!, hi[k]!);
    cum.volume[k + 1] = cum.volume[k]! + volume[k]!;
    cum.turnover[k + 1] = cum.turnover[k]! + volume[k]! * price((at[k]! + at[k + 1]!) / 2);
    cum.high[k + 1] = Math.max(cum.high[k]!, high);
    cum.low[k + 1] = Math.min(cum.low[k]!, low);
  }
  return cum;
}

export interface TodayBars {
  /** A new day: the minutes kept are yesterday's. */
  clear(): void;
  /** `l`'s bars for `range` on `day`, to the tick in progress; a daily range ends in today's bar, from its quote. */
  barsOf(l: Live, range: Range, day: number, quote: () => Quote): Bar[];
}

export function createTodayBars(model: Model): TodayBars {
  const dailyBar = createDailyBars(model);
  const minuteBars = new Map<string, Bar[]>();

  /** Today's first `whole` minutes, made once each. */
  function wholeMinutes(l: Live, day: number, whole: number): Bar[] {
    const done = minuteBars.get(l.inst.symbol) ?? [];
    minuteBars.set(l.inst.symbol, done);
    if (done.length < whole) {
      const [upTo, from] = [whole * SLOTS_PER_MINUTE, done.length * SLOTS_PER_MINUTE];
      done.push(...pathBars(model, l.inst, day, l.path, SLOTS_PER_MINUTE, upTo, from));
    }
    return done;
  }

  /** The minute in progress, from slot `from`: its finished slots, and the slot in progress so far. */
  function minuteInProgress(l: Live, day: number, from: number): Bar {
    const { k } = l.slot;
    // Before its first slot has finished, the minute so far is the slot in progress alone.
    const flat = (p: number): Bar => ({ time: 0, open: p, high: p, low: p, close: p, volume: 0 });
    const [part] =
      from < k
        ? pathBars(model, l.inst, day, l.path, k - from, k, from)
        : [flat(model.priceOf(l.inst, l.path.at[from]!))];
    const { open } = part!;
    const close = l.last;
    return {
      time: dayStart(day) + from * SLOT_MS,
      open,
      close,
      high: Math.max(part!.high, l.slot.high, open, close),
      low: Math.min(part!.low, l.slot.low, open, close),
      volume: part!.volume + l.slot.volume,
    };
  }

  function todayBars(l: Live, day: number): Bar[] {
    const whole = Math.floor(l.slot.k / SLOTS_PER_MINUTE);
    return [...wholeMinutes(l, day, whole), minuteInProgress(l, day, whole * SLOTS_PER_MINUTE)];
  }

  function barsOf(l: Live, range: Range, day: number, quote: () => Quote): Bar[] {
    const today = todayBars(l, day);
    if (range === "1D") return today;
    if (range === "5D") {
      const before: Bar[] = [];
      for (let d = day - SLOTTED_DAYS; d < day; d++)
        before.push(...pathBars(model, l.inst, d, model.pathOf(l.inst, d), 30 * SLOTS_PER_MINUTE));
      return [...before, ...aggregate(today, 30 * MINUTE, dayStart(day))];
    }
    const q = quote();
    const bars: Bar[] = [];
    for (let d = day - DAYS_SHOWN[range]; d < day; d++) bars.push(dailyBar(l.inst, d, day));
    bars.push({
      time: dayStart(day),
      open: q.prevClose,
      high: q.high,
      low: q.low,
      close: q.last,
      volume: q.volume,
    });
    return bars;
  }

  return { clear: () => minuteBars.clear(), barsOf };
}
