/** Price bars, whoever makes them: the simulator, Kraken's history, and a chart that merges them to fit. */
import { facts } from "./classes";
import type { Bar, Instrument, Range } from "./types";

export const MINUTE = 60_000;
export const DAY_MS = 24 * 60 * MINUTE;

/** What each range covers, whoever's bars it shows: how many days, today among them, and whether its bars are parts
 *  of a day (minutes, half hours) rather than whole days. */
export const RANGE_FACTS: Record<Range, { days: number; intraday: boolean }> = {
  "1D": { days: 1, intraday: true },
  "5D": { days: 5, intraday: true },
  "1M": { days: 31, intraday: false },
  "6M": { days: 183, intraday: false },
  "1Y": { days: 366, intraday: false },
};

/** Bars of one size merged into bars of a larger one (1-minute bars into half hours, for 5D). */
export function aggregate(bars: readonly Bar[], size: number, origin: number): Bar[] {
  const out: Bar[] = [];
  for (const b of bars) {
    const time = origin + Math.floor((b.time - origin) / size) * size;
    const last = out[out.length - 1];
    if (last && last.time === time) {
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume += b.volume;
    } else out.push({ ...b, time });
  }
  return out;
}

/** How one day comes, for a 1D chart or a sparkline: the simulator's day is midnight to midnight UTC in one-minute
 *  bars; a coin's is the last 24 hours, in Kraken's 5-minute bars. */
export const daySpan = (inst: Instrument) => ({
  minutes: 24 * 60,
  bar: facts(inst).continuous ? 5 : 1,
});
