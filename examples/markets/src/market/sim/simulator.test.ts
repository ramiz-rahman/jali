import { describe, expect, it } from "vite-plus/test";
import { isBond } from "../classes";
import type { MarketData, Quote } from "../types";
import { createSimulator } from ".";
import { eventsOn } from "./calendar";
import { dayOf, SLOT_MS } from "./clock";
import { bondPrice, INSTRUMENTS } from "./instruments";
import { createModel } from "./model";

// A fixed moment, so the tests never depend on when they run: Thursday 19 November 2026, 11:45 UTC, a slot's start.
const start = Date.UTC(2026, 10, 19, 11, 45);
const sim = (seed = 7, at = start) => createSimulator({ seed, start: at });

/** A simulated quote: the simulator has one for every instrument from the start. */
function quoteOf(m: MarketData, symbol: string): Quote {
  const q = m.snapshot({ channel: "quote", symbol });
  if (!q) throw new Error(`${symbol} has no quote`);
  return q;
}

describe("the market simulator", () => {
  it("has the instruments the brief asks for", () => {
    const count = (c: string) => INSTRUMENTS.filter((i) => i.assetClass === c).length;
    expect(count("equity")).toBe(40);
    expect(count("govt")).toBeGreaterThanOrEqual(4);
    expect(count("corp")).toBeGreaterThanOrEqual(2);
    expect(count("fx")).toBe(6);
    expect(count("index")).toBe(4);
    expect(new Set(INSTRUMENTS.map((i) => i.symbol)).size).toBe(INSTRUMENTS.length);
  });

  it("is the same market for the same seed", () => {
    const a = sim();
    const b = sim();
    a.step(400);
    b.step(400);
    for (const { symbol } of INSTRUMENTS)
      expect(a.snapshot({ channel: "quote", symbol })).toEqual(
        b.snapshot({ channel: "quote", symbol }),
      );
    expect(a.snapshot({ channel: "news" })).toEqual(b.snapshot({ channel: "news" }));
    expect(a.snapshot({ channel: "trades", symbol: "LMNA" })).toEqual(
      b.snapshot({ channel: "trades", symbol: "LMNA" }),
    );
  });

  it("is a different market for another seed", () => {
    expect(quoteOf(sim(7), "LMNA").last).not.toBe(quoteOf(sim(8), "LMNA").last);
  });

  it("is a function of the time: a market started later is the one that ran on to then", () => {
    const ran = sim();
    ran.step(4 * 37); // 37 seconds
    const reloaded = sim(7, start + 37_000);
    for (const symbol of ["LMNA", "GOV10Y", "EURUSD", "MX40"]) {
      const [a, b] = [quoteOf(ran, symbol), quoteOf(reloaded, symbol)];
      expect([b.bid, b.ask, b.last, b.high, b.low]).toEqual([a.bid, a.ask, a.last, a.high, a.low]);
      expect(b.volume).toBeCloseTo(a.volume, 0);
    }
    expect(reloaded.snapshot({ channel: "news" })).toEqual(ran.snapshot({ channel: "news" }));
  });

  it("trades around the clock: today began at midnight UTC and has bars and volume since", () => {
    const m = sim();
    expect(m.snapshot({ channel: "clock" })).toBe(start);
    const bars = m.snapshot({ channel: "bars", symbol: "LMNA", range: "1D" });
    expect(bars).toHaveLength(11 * 60 + 45 + 1); // a minute at a time, and the one in progress
    expect(bars[0]?.time).toBe(Date.UTC(2026, 10, 19));
    expect(quoteOf(m, "LMNA").volume).toBeGreaterThan(0);
    expect(m.snapshot({ channel: "news" }).length).toBeGreaterThan(5);
  });

  it("closes a day where the next one opens", () => {
    const late = sim(7, Date.UTC(2026, 10, 19, 23, 59, 59));
    const next = sim(7, Date.UTC(2026, 10, 20, 0, 0, 30));
    const close = quoteOf(late, "LMNA").last;
    expect(quoteOf(next, "LMNA").prevClose).toBeCloseTo(close, 1);
    const year = next.snapshot({ channel: "bars", symbol: "LMNA", range: "1Y" });
    expect(year.at(-2)!.close).toBe(quoteOf(next, "LMNA").prevClose);
  });

  it("keeps every quote sane: bid below ask, last inside the day's range, the change from yesterday", () => {
    const m = sim();
    m.step(200);
    for (const inst of INSTRUMENTS) {
      const q = quoteOf(m, inst.symbol);
      if (inst.assetClass === "index") expect(q.bid).toBe(q.ask);
      else expect(q.bid).toBeLessThan(q.ask);
      expect(q.low).toBeLessThanOrEqual(q.last);
      expect(q.high).toBeGreaterThanOrEqual(q.last);
      expect(q.change).toBeCloseTo(q.last - q.prevClose, 8);
    }
  });

  it("moves prices by realistic amounts, over a day and over a year", () => {
    const m = sim();
    for (const inst of INSTRUMENTS.filter((i) => i.assetClass === "equity"))
      expect(Math.abs(quoteOf(m, inst.symbol).changePct)).toBeLessThan(9);
    expect(Math.abs(quoteOf(m, "EURUSD").changePct)).toBeLessThan(1.5);
    expect(Math.abs(quoteOf(m, "GOV10Y").yield!.changeBp)).toBeLessThan(30);
    // A year on from the anchor, prices have wandered, as real ones do, but not off the map.
    const later = sim(7, Date.UTC(2027, 10, 19, 12));
    for (const symbol of ["LMNA", "HRBK", "GRDL"]) {
      const was = INSTRUMENTS.find((i) => i.symbol === symbol)!.prevClose;
      expect(quoteOf(later, symbol).last / was).toBeGreaterThan(0.35);
      expect(quoteOf(later, symbol).last / was).toBeLessThan(2.8);
    }
  });

  it("builds bars that hold their own prices: low ≤ open, close ≤ high", () => {
    const m = sim();
    m.step(100);
    for (const range of ["1D", "5D", "1M", "6M", "1Y"] as const) {
      const bars = m.snapshot({ channel: "bars", symbol: "ORBD", range });
      expect(bars.length).toBeGreaterThan(range === "1M" ? 20 : 50);
      for (const b of bars) {
        expect(b.low).toBeLessThanOrEqual(Math.min(b.open, b.close) + 1e-9);
        expect(b.high).toBeGreaterThanOrEqual(Math.max(b.open, b.close) - 1e-9);
      }
      for (let i = 1; i < bars.length; i++) {
        expect(bars[i]!.time).toBeGreaterThan(bars[i - 1]!.time);
        // One unbroken line: each bar opens where the last one closed.
        if (range !== "1D" && range !== "5D")
          expect(bars[i]!.open).toBeCloseTo(bars[i - 1]!.close, 9);
      }
    }
    expect(m.snapshot({ channel: "bars", symbol: "ORBD", range: "1Y" })).toHaveLength(366);
  });

  it("keeps an order book with depth, best prices first, at the quote", () => {
    const m = sim();
    m.step(10);
    const book = m.snapshot({ channel: "book", symbol: "HRBK" });
    const q = quoteOf(m, "HRBK");
    expect(book.bids).toHaveLength(10);
    expect(book.asks).toHaveLength(10);
    expect(book.bids[0]!.price).toBe(q.bid);
    expect(book.asks[0]!.price).toBe(q.ask);
    for (let i = 1; i < 10; i++) {
      expect(book.bids[i]!.price).toBeLessThan(book.bids[i - 1]!.price);
      expect(book.asks[i]!.price).toBeGreaterThan(book.asks[i - 1]!.price);
    }
  });

  it("prints trades at the bid or the ask, newest first, and adds them to the volume", () => {
    const m = sim();
    const before = quoteOf(m, "LMNA").volume;
    const prints: number[] = [];
    m.subscribe({ channel: "trades", symbol: "LMNA" }, (t) => prints.push(t[0]!.id));
    m.snapshot({ channel: "trades", symbol: "LMNA" });
    m.step(40); // ten seconds, inside one slot
    const trades = m.snapshot({ channel: "trades", symbol: "LMNA" });
    expect(prints.length).toBeGreaterThan(5);
    for (let i = 1; i < trades.length; i++)
      expect(trades[i - 1]!.time).toBeGreaterThanOrEqual(trades[i]!.time);
    const traded = trades.filter((t) => t.time > start).reduce((s, t) => s + t.size, 0);
    expect(quoteOf(m, "LMNA").volume).toBeCloseTo(before + traded, 4);
  });

  it("prices bonds from their yields: a higher yield is a lower price", () => {
    expect(bondPrice(4, 4, 10)).toBeCloseTo(100, 6);
    expect(bondPrice(5, 4, 10)).toBeLessThan(bondPrice(4, 4, 10));
    const m = sim();
    m.step(50);
    const q = quoteOf(m, "GOV10Y");
    const inst = m.instrument("GOV10Y");
    if (!inst || !isBond(inst) || !q.yield) throw new Error("GOV10Y is a bond with a yield");
    expect(Math.sign(q.change)).toBe(-Math.sign(q.yield.changeBp));
    expect(bondPrice(q.yield.pct, inst.coupon, inst.maturity)).toBeCloseTo((q.bid + q.ask) / 2, 1);
  });

  it("moves an index with its members", () => {
    const m = sim();
    m.step(200);
    const index = m.instrument("MXTEC");
    if (index?.assetClass !== "index") throw new Error("MXTEC is an index");
    const level = quoteOf(m, "MXTEC");
    const members = index.members.map((s) => quoteOf(m, s));
    const up = members.filter((q) => q.change > 0).length;
    // Mostly up members, an index up; mostly down, down. (Weights can tip a close call either way.)
    if (up >= 6) expect(level.change).toBeGreaterThan(0);
    if (up <= 2) expect(level.change).toBeLessThan(0);
  });

  it("tells a subscriber only while it is subscribed", () => {
    const m = sim();
    let calls = 0;
    const stop = m.subscribe({ channel: "quote", symbol: "EURUSD" }, () => calls++);
    m.step(20);
    const seen = calls;
    expect(seen).toBeGreaterThan(0);
    stop();
    m.step(20);
    expect(calls).toBe(seen);
  });

  it("refuses an instrument it does not have", () => {
    expect(() => sim().snapshot({ channel: "quote", symbol: "NOPE" })).toThrow(
      /Unknown instrument/,
    );
  });
});

describe("the market's calendar and news", () => {
  it("has the releases of a month on their days", () => {
    const december = Array.from({ length: 31 }, (_, i) => dayOf(Date.UTC(2026, 11, i + 1)));
    const on = (kind: string) =>
      december
        .filter((d) => eventsOn(7, d).some((e) => e.kind === kind))
        .map((d) => new Date(d * 86_400_000).getUTCDate());
    expect(on("jobs")).toEqual([4]); // the first Friday
    expect(on("inflation")).toEqual([16]);
    expect(on("retail")).toEqual([17]);
    expect(on("decision")).toEqual([16]);
    expect(on("auction")).toEqual([8]);
  });

  it("reports a release as it lands, in the direction its yields moved", () => {
    const m = sim(7, Date.UTC(2026, 11, 4, 15));
    const result = m.snapshot({ channel: "news" }).find((h) => h.title.startsWith("Hiring "));
    expect(result).toBeDefined();
    const before = createSimulator({ seed: 7, start: Date.UTC(2026, 11, 4, 13, 29, 45) });
    const after = createSimulator({ seed: 7, start: Date.UTC(2026, 11, 4, 13, 31) });
    const moved = quoteOf(after, "GOV2Y").yield!.pct - quoteOf(before, "GOV2Y").yield!.pct;
    if (/beats/.test(result!.title)) expect(moved).toBeGreaterThan(0);
    if (/slows/.test(result!.title)) expect(moved).toBeLessThan(0);
    expect(result!.body).toMatch(moved > 0 ? /rose/ : /fell/);
  });

  it("moves a share on its news day, as its headline says", () => {
    const model = createModel(7, INSTRUMENTS);
    // The first share with news, from the day before the fixed moment back.
    let day = dayOf(start);
    const first = () =>
      INSTRUMENTS.flatMap((inst) => {
        const n = model.newsDayOf(inst, day);
        return n ? [{ inst, ...n }] : [];
      })[0];
    let news = first();
    while (!news) {
      day--;
      news = first();
    }
    const path = model.pathOf(news.inst, day);
    const jump = Math.log(path.at[news.slot + 1]! / path.at[news.slot]!);
    expect(Math.sign(jump)).toBe(Math.sign(news.size));
    expect(Math.abs(jump)).toBeGreaterThan(Math.abs(news.size) * 0.7);
    const m = sim(7, (day + 1) * 86_400_000 - 60_000);
    const headline = m
      .snapshot({ channel: "news", symbol: news.inst.symbol })
      .find((h) => h.time === day * 86_400_000 + (news.slot + 2) * SLOT_MS);
    expect(headline?.title).toMatch(
      news.size > 0 ? /jumps|rises|climbs|gains|surges/ : /slides|falls|drops|weakens|slumps/,
    );
  });

  it("never runs the same headline twice in a day", () => {
    for (let d = 0; d < 10; d++) {
      const m = sim(7, Date.UTC(2026, 10, 10 + d, 23, 59));
      const today = m
        .snapshot({ channel: "news" })
        .filter((h) => h.time >= Date.UTC(2026, 10, 10 + d));
      expect(new Set(today.map((h) => h.title)).size).toBe(today.length);
      expect(today.length).toBeGreaterThan(8);
      expect(today.length).toBeLessThan(40);
    }
  });
});
