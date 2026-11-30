/**
 * The simulator's market, pinned: for seed 7 at fixed moments, its quotes, books, tapes, bars and news exactly as
 * they are. simulator.test.ts checks what the market is like; this checks that it is still the same market, so a
 * change to how the simulator is written can't move a price, a trade or a headline by the order of a draw.
 *
 * The snapshot is the market itself: never update it to make this pass. A change that means to move the market says
 * so in docs/DECISIONS.md, as 23 Nov 2026's did.
 */
import { describe, expect, it } from "vite-plus/test";
import type { Bar, Book, Headline, Quote, Range, Trade } from "../types";
import { RANGES } from "../types";
import { createSimulator, type Simulator } from ".";
import { INSTRUMENTS } from "./instruments";

// The fixed moment simulator.test.ts uses: Thursday 19 November 2026, 11:45 UTC.
const start = Date.UTC(2026, 10, 19, 11, 45);
const sim = (at: number) => createSimulator({ seed: 7, start: at });

/** A sample of every class: a large share, a small one, a bill, a long bond, a company's bond, two pairs, indices. */
const SAMPLE = ["LMNA", "CRMB", "GOV3M", "GOV10Y", "TDLN36", "EURUSD", "USDJPY", "MX40", "MXTEC"];

/** A fraction to 12 significant digits: the market to far more than any price shows, while the last bit or two of a
 *  float, which can differ from one machine to another, stays out of the snapshot. Whole numbers (times, ids) are exact. */
const n = (x: number) => (Number.isInteger(x) ? x : Number(x.toPrecision(12)));

const quoteLine = (q: Quote | null) =>
  q
    ? [
        q.symbol,
        q.bid,
        q.ask,
        q.bidSize,
        q.askSize,
        q.last,
        q.change,
        q.changePct,
        q.high,
        q.low,
        q.prevClose,
        q.volume,
        q.vwap,
        q.tickDir,
        q.time,
        q.yield ? `${n(q.yield.pct)}%/${n(q.yield.changeBp)}bp` : "",
      ]
        .map((v) => (typeof v === "number" ? n(v) : v))
        .join(" ")
    : "null";
const tradeLine = (t: Trade) => [t.id, t.time, t.side, n(t.price), n(t.size)].join(" ");
const barLine = (b: Bar) =>
  [b.time, n(b.open), n(b.high), n(b.low), n(b.close), n(b.volume)].join(" ");
const bookLine = (b: Book) =>
  [...b.bids.slice(0, 3), ...b.asks.slice(0, 3)]
    .map((l) => `${n(l.price)}x${n(l.size)}/${l.orders ?? ""}`)
    .join(" ");
const headlineLine = (h: Headline) =>
  `${h.id} ${h.time} [${h.symbols.join(",")}] ${h.source}: ${h.title} | ${h.body}`;

/** Every bar of a range, summed, so one changed bar anywhere shows; and its two ends as they are. */
function barsOf(m: Simulator, symbol: string, range: Range) {
  const bars = m.snapshot({ channel: "bars", symbol, range });
  const sum = (pick: (b: Bar) => number) => bars.reduce((s, b) => s + pick(b), 0);
  return [
    `${symbol} ${range} ${bars.length} bars`,
    barLine(bars[0]!),
    barLine(bars.at(-1)!),
    `sums ${[sum((b) => b.open), sum((b) => b.high), sum((b) => b.low), sum((b) => b.close), sum((b) => b.volume)].map(n).join(" ")}`,
  ];
}

const tapeOf = (m: Simulator, symbol: string, count = 5) =>
  m.snapshot({ channel: "trades", symbol }).slice(0, count).map(tradeLine);

const newsOf = (m: Simulator) => m.snapshot({ channel: "news" }).map(headlineLine);

describe("the simulator's market, pinned for seed 7", () => {
  it("ticks on as it did: quotes, books and tapes after 100 seconds", () => {
    const m = sim(start);
    // A tape asked for before the ticks, so it grows print by print.
    m.snapshot({ channel: "trades", symbol: "LMNA" });
    m.step(400);
    expect({
      quotes: INSTRUMENTS.map((i) => quoteLine(m.snapshot({ channel: "quote", symbol: i.symbol }))),
      books: SAMPLE.map((s) => `${s} ${bookLine(m.snapshot({ channel: "book", symbol: s }))}`),
      tapes: SAMPLE.map((s) => [s, ...tapeOf(m, s)]),
    }).toMatchSnapshot();
  });

  it("has the bars it had, for every range", () => {
    const m = sim(start);
    m.step(400);
    expect(SAMPLE.flatMap((s) => RANGES.flatMap((r) => barsOf(m, s, r)))).toMatchSnapshot();
  });

  it("has the news it had", () => {
    const m = sim(start);
    m.step(400);
    expect(newsOf(m)).toMatchSnapshot();
  });

  it("is the same market when opened later: a jump, not ticks", () => {
    const m = sim(start + 37_000);
    expect({
      quotes: SAMPLE.map((s) => quoteLine(m.snapshot({ channel: "quote", symbol: s }))),
      tapes: SAMPLE.map((s) => [s, ...tapeOf(m, s, 12)]),
    }).toMatchSnapshot();
  });

  it("moves on a release as it did: the jobs report, 4 December 2026", () => {
    const m = sim(Date.UTC(2026, 11, 4, 13, 29, 30));
    m.step(240); // a minute, through the release at 13:30
    expect({
      quotes: SAMPLE.map((s) => quoteLine(m.snapshot({ channel: "quote", symbol: s }))),
      tapes: ["GOV2Y", "EURUSD"].map((s) => [s, ...tapeOf(m, s)]),
      news: newsOf(m).slice(0, 12),
    }).toMatchSnapshot();
  });

  it("tells each topic's subscribers on the ticks it did", () => {
    const m = sim(Date.UTC(2026, 10, 19, 23, 58));
    const told: Record<string, number[]> = {};
    let step = 0;
    const count = (name: string) => () => (told[name] ??= []).push(step);
    for (const symbol of SAMPLE) {
      m.subscribe({ channel: "quote", symbol }, count(`${symbol} quote`));
      m.subscribe({ channel: "trades", symbol }, count(`${symbol} trades`));
      m.subscribe({ channel: "bars", symbol, range: "1D" }, count(`${symbol} bars`));
      m.subscribe({ channel: "book", symbol }, count(`${symbol} book`));
    }
    m.subscribe({ channel: "news" }, count("news"));
    m.subscribe({ channel: "news", symbol: "MX40" }, count("MX40 news"));
    m.subscribe({ channel: "clock" }, count("clock"));
    // Two minutes of ticks, through midnight.
    for (step = 0; step < 480; step++) m.step();
    expect(
      Object.entries(told).map(([name, steps]) => `${name}: ${steps.length} ${steps.join(",")}`),
    ).toMatchSnapshot();
  });

  it("crosses midnight as it did", () => {
    const m = sim(Date.UTC(2026, 10, 19, 23, 59, 50));
    m.snapshot({ channel: "trades", symbol: "LMNA" });
    m.step(80); // twenty seconds, into the next day
    expect({
      quotes: SAMPLE.map((s) => quoteLine(m.snapshot({ channel: "quote", symbol: s }))),
      tape: tapeOf(m, "LMNA", 20),
      bars: barsOf(m, "LMNA", "1D"),
      news: newsOf(m).slice(0, 5),
    }).toMatchSnapshot();
  });
});
