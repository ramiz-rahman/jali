/**
 * The live tape and the day's totals agree (#68): a slot's prints add up to its volume, a finished slot keeps the range
 * its trades made, and yesterday's headlines keep their ids whether or not the day is worked out with its reports.
 */
import { describe, expect, it } from "vite-plus/test";
import type { MarketData, Quote } from "../types";
import { createSimulator } from ".";
import { dayOf } from "./clock";
import { INSTRUMENTS } from "./instruments";
import { createModel } from "./model";
import { newsOf } from "./news";

const quoteOf = (m: MarketData, symbol: string): Quote => m.snapshot({ channel: "quote", symbol })!;

/** The quotes of `symbols`, a tick at a time for `ticks` ticks (four a second) from `start`. */
function watch(start: number, symbols: string[], ticks: number) {
  const m = createSimulator({ seed: 7, start });
  const seen = symbols.map(() => [] as Quote[]);
  for (let t = 0; t < ticks; t++) {
    symbols.forEach((s, i) => seen[i]!.push({ ...quoteOf(m, s) }));
    m.step(1);
  }
  return seen;
}

describe("the day's totals, as the tape runs on", () => {
  it("never take back volume when a slot ends (EURUSD, 11:45, seed 7)", () => {
    const [eurusd] = watch(Date.UTC(2026, 10, 19, 11, 45), ["EURUSD"], 4 * 60);
    for (let i = 1; i < eurusd!.length; i++)
      expect(eurusd![i]!.volume).toBeGreaterThanOrEqual(eurusd![i - 1]!.volume);
  });

  it("never narrow the day's range when a slot ends (GOV10Y, midnight, seed 7)", () => {
    const [gov] = watch(Date.UTC(2026, 10, 19, 0, 0), ["GOV10Y"], 4 * 60);
    for (let i = 1; i < gov!.length; i++) {
      expect(gov![i]!.high).toBeGreaterThanOrEqual(gov![i - 1]!.high);
      expect(gov![i]!.low).toBeLessThanOrEqual(gov![i - 1]!.low);
    }
  });
});

describe("yesterday's headlines", () => {
  it("are the same headlines, with the same numbers, worked out with the market reports or without", () => {
    const source = { model: createModel(7, INSTRUMENTS), instruments: INSTRUMENTS };
    const day = dayOf(Date.UTC(2026, 10, 18));
    const without = newsOf(source, day, false);
    const withReports = new Map(newsOf(source, day, true).map((d) => [d.key, d]));
    expect(without.length).toBeGreaterThan(5);
    for (const d of without) expect(withReports.get(d.key)).toEqual(d);
  });
});
