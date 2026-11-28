/**
 * A simulated market behind the `MarketData` interface. Its prices are a fixed function of time (model.ts): every
 * load, tab and visitor sees the same price at the same moment, and each day's close is the next day's previous
 * close. It trades around the clock, beside the real crypto; a day is a UTC calendar day (clock.ts).
 *
 * Within a 15-second slot, the price ticks four times a second between the slot's two ends, and the slot's trades
 * print at the bid or the ask as their ticks come. Shares move with the market and their sector, bonds along the
 * curve, currencies with the dollar; data releases and company news move them at their times, and the news says so
 * (news.ts). An index is its members, weighted by market value.
 *
 *   const market = createSimulator({ seed: 7, start });
 *   market.step(40);             // ten seconds of market time, at once (tests)
 *   const stop = market.run();   // or in real time (the app)
 */
import { aggregate, MINUTE } from "../bars";
import { isBond } from "../classes";
import { readWith, createTopicHub } from "../topics";
import type { Bar, Headline, MarketData, Quote, Range, Topic, Trade } from "../types";
import { bookOf } from "./book";
import { dayOf, dayStart, SLOT_MS, SLOTS, SLOTS_PER_MINUTE } from "./clock";
import { createDailyBars, DAYS_SHOWN, pathBars, SLOTTED_DAYS } from "./history";
import { INSTRUMENTS, type SimInstrument } from "./instruments";
import { createLive, round, type Live, type Print } from "./live";
import { createModel, SHAPE } from "./model";
import { newsOf, type Dated } from "./news";
import { createRandom, noise, seedOf, STREAM } from "./random";

export interface SimulatorOptions {
  /** Default 1. The same seed is the same market, at every moment. */
  seed?: number;
  /** Market time when the simulation starts, ms since the epoch. Default: now, the clock of the live crypto beside
   *  it. */
  start?: number;
  /** Market time per step, in ms: it must divide a slot (15 s). Default 250: four ticks a second. */
  tickMs?: number;
  instruments?: readonly SimInstrument[];
}

export interface Simulator extends MarketData {
  readonly instruments: readonly SimInstrument[];
  /** Move the market on by `count` steps. */
  step(count?: number): void;
  /** The market's clock, ms since the epoch. */
  now(): number;
  /** Follow the real clock until the returned function is called. */
  run(): () => void;
}

/** Recent trades kept for a tape, and how far back one is filled when first asked for. */
const TAPE = 200;
const TAPE_SLOTS = 40;
const MAX_NEWS = 300;

export function createSimulator(options: SimulatorOptions = {}): Simulator {
  const seed = options.seed ?? 1;
  const tickMs = options.tickMs ?? 250;
  const TICKS = SLOT_MS / tickMs;
  if (!Number.isInteger(TICKS)) throw new RangeError("tickMs must divide 15,000");
  const instruments = options.instruments ?? INSTRUMENTS;
  const model = createModel(seed, instruments);
  const dailyBar = createDailyBars(model);

  const lives = new Map(instruments.map((i) => [i.symbol, createLive(i)]));
  const all = [...lives.values()];
  const members = all.filter((l) => l.inst.assetClass !== "index");
  const indices = all.filter((l) => l.inst.assetClass === "index");
  const price = (l: Live, level: number) => model.priceOf(l.inst, level);

  let now = options.start ?? Date.now();
  let day = Number.NaN;
  /** Headlines out so far (newest first), those still to come today (oldest first), and those new this tick. */
  let news: Headline[] = [];
  let upcoming: Headline[] = [];
  let freshNews: Headline[] = [];

  // ---------- a day ----------

  function setDay(d: number) {
    day = d;
    model.pin(d);
    for (const l of all) {
      l.path = model.pathOf(l.inst, d);
      l.cum = totals(l);
      l.slot = -1;
    }
    minuteBars.clear();
    // Yesterday's news and today's, each numbered by its day so a headline keeps its id.
    const numbered = (items: Dated[], of: number): Headline[] =>
      items.map(({ time, draft }, i) => ({ id: of * 1000 + i, time, ...draft }));
    const items = [
      ...numbered(newsOf({ model, instruments }, d - 1, false), d - 1),
      ...numbered(newsOf({ model, instruments }, d, true), d),
    ];
    news = items
      .filter((h) => h.time <= now)
      .reverse()
      .slice(0, MAX_NEWS);
    upcoming = items.filter((h) => h.time > now);
    freshNews = [...news];
  }

  /** Before each slot: the day's volume, turnover, and highest and lowest price so far. */
  function totals(l: Live): Live["cum"] {
    const { at, hi, lo, volume } = l.path;
    const cum = {
      volume: new Float64Array(SLOTS + 1),
      turnover: new Float64Array(SLOTS + 1),
      high: new Float64Array(SLOTS + 1),
      low: new Float64Array(SLOTS + 1),
    };
    const open = price(l, at[0]!);
    cum.high[0] = open;
    cum.low[0] = open;
    for (let k = 0; k < SLOTS; k++) {
      const [low, high] = model.priceRange(l.inst, lo[k]!, hi[k]!);
      cum.volume[k + 1] = cum.volume[k]! + volume[k]!;
      cum.turnover[k + 1] = cum.turnover[k]! + volume[k]! * price(l, (at[k]! + at[k + 1]!) / 2);
      cum.high[k + 1] = Math.max(cum.high[k]!, high);
      cum.low[k + 1] = Math.min(cum.low[k]!, low);
    }
    return cum;
  }

  // ---------- a slot ----------

  /** The slot's levels, tick by tick: from its start to its end, wandering inside its range. */
  function microOf(l: Live, k: number): Float64Array {
    const { at, hi, lo } = l.path;
    const a = at[k]!;
    const b = at[k + 1]!;
    const r = createRandom(seedOf(seed, STREAM.micro, l.h, day, k));
    const sd = (model.slotVol(l.inst, k, a) / Math.sqrt(TICKS)) * 0.8;
    const walk = new Float64Array(TICKS + 1);
    for (let j = 1; j <= TICKS; j++) walk[j] = walk[j - 1]! + sd * r.gauss();
    const micro = new Float64Array(TICKS + 1);
    for (let j = 0; j <= TICKS; j++) {
      const x = a + ((b - a) * j) / TICKS + walk[j]! - (walk[TICKS]! * j) / TICKS;
      micro[j] = Math.min(hi[k]!, Math.max(lo[k]!, x));
    }
    return micro;
  }

  /** The slot's trades: how many as busy as the hour is, sizes adding up to its volume, leaning with its move. */
  function printsOf(l: Live, k: number): Print[] {
    if (!l.rate) return [];
    const r = createRandom(seedOf(seed, STREAM.prints, l.h, day, k));
    const n = Math.min(80, r.poisson(l.rate * SHAPE[k]! * (SLOT_MS / 1000)));
    if (!n) return [];
    const weights = Array.from({ length: n }, () => Math.exp(0.9 * r.gauss() - 0.4));
    const sum = weights.reduce((s, w) => s + w, 0);
    const { at } = l.path;
    const rise = price(l, at[k + 1]!) - price(l, at[k]!);
    const lean = Math.max(-0.3, Math.min(0.3, rise / (price(l, at[k]!) * 0.0004 + 1e-12)));
    const ticks = Array.from({ length: n }, () => r.int(0, TICKS - 1)).sort((a, b) => a - b);
    return ticks.map((tick, i) => ({
      tick,
      side: r.next() < 0.5 + lean ? "buy" : "sell",
      size: Math.max(l.lot, Math.round((l.path.volume[k]! * weights[i]!) / sum / l.lot) * l.lot),
    }));
  }

  /** The touch at tick `j` of the slot whose levels are `l.micro`. */
  function touch(l: Live, j: number): [number, number] {
    const { inst } = l;
    const p = price(l, l.micro[j]!);
    const spread = l.spreadTicks * inst.tick;
    const bid = round(Math.floor((p - spread / 2) / inst.tick + 1e-6) * inst.tick, inst.decimals);
    return [bid, round(bid + spread, inst.decimals)];
  }

  function enterSlot(l: Live, k: number) {
    l.slot = k;
    l.micro = microOf(l, k);
    l.prints = printsOf(l, k);
    l.printed = 0;
    l.slotVolume = 0;
    l.slotTurnover = 0;
    l.slotHigh = -Infinity;
    l.slotLow = Infinity;
  }

  const tradeOf = (l: Live, k: number, i: number, p: Print, at: number): Trade => ({
    id: (day * SLOTS + k) * 128 + i,
    symbol: l.inst.symbol,
    price: at,
    size: p.size,
    side: p.side,
    time: dayStart(day) + k * SLOT_MS + p.tick * tickMs,
  });

  /** A finished slot's trades, at the prices they printed at. */
  function slotTrades(l: Live, k: number): Trade[] {
    const saved = l.micro;
    l.micro = microOf(l, k);
    const out = printsOf(l, k).map((p, i) => {
      const [bid, ask] = touch(l, p.tick);
      return tradeOf(l, k, i, p, p.side === "buy" ? ask : bid);
    });
    l.micro = saved;
    return out;
  }

  /** The last trade before the slot in progress, for its last price after a jump. */
  function lastBefore(l: Live, k: number): number | undefined {
    for (let s = k - 1; s >= Math.max(0, k - TAPE_SLOTS); s--) {
      const t = slotTrades(l, s);
      if (t.length) return t[t.length - 1]!.price;
    }
    return undefined;
  }

  // ---------- moving on ----------

  /** The market at `t`. `detailed`: tick by tick, each print added to its tape; else a jump, tapes filled again. */
  function moveTo(t: number, detailed: boolean) {
    now = t;
    const d = dayOf(t);
    if (d !== day) setDay(d);
    const into = t - dayStart(d);
    const k = Math.min(SLOTS - 1, Math.floor(into / SLOT_MS));
    const j = Math.min(TICKS - 1, Math.floor((into - k * SLOT_MS) / tickMs));

    for (const l of members) {
      l.moved = false;
      l.traded = false;
      const next = detailed && l.slot !== -1 && k === l.slot + 1;
      // A tick on into the next slot: the last slot's late trades print first.
      if (next) printUpTo(l, TICKS - 1, detailed);
      if (l.slot !== k) {
        const jumped = !next;
        enterSlot(l, k);
        if (jumped) {
          l.trades = null;
          l.last = lastBefore(l, k) ?? price(l, l.micro[0]!);
        }
      }
      const before = l.mid;
      l.mid = l.micro[j]!;
      const [bid, ask] = touch(l, j);
      if (bid !== l.bid || ask !== l.ask || l.mid !== before) l.moved = true;
      l.bid = bid;
      l.ask = ask;
      const lots = (x: number) => Math.max(1, Math.round(x / l.lot)) * l.lot;
      l.bidSize = lots(l.size * (2 + 4 * noise(seed, STREAM.bidSize, l.h, day, k, j)));
      l.askSize = lots(l.size * (2 + 4 * noise(seed, STREAM.askSize, l.h, day, k, j)));
      const p = price(l, l.mid);
      l.slotHigh = Math.max(l.slotHigh, p);
      l.slotLow = Math.min(l.slotLow, p);

      printUpTo(l, j, detailed);
      // Currencies have no single exchange price: their last is the mid.
      if (l.inst.assetClass === "fx") setLast(l, round(p, l.inst.decimals));
      if (l.moved || l.traded) l.quote = null;
    }

    for (const l of indices) {
      if (l.slot !== k) {
        l.slot = k;
        l.slotHigh = -Infinity;
        l.slotLow = Infinity;
      }
      const level =
        l.inst.prevClose *
        model
          .membersOf(l.inst)
          .reduce((s, m) => s + (m.weight * lives.get(m.inst.symbol)!.mid) / m.inst.prevClose, 0);
      const rounded = round(level, l.inst.decimals);
      l.moved = rounded !== l.last;
      l.mid = level;
      l.bid = l.ask = rounded;
      if (l.moved) setLast(l, rounded);
      l.slotHigh = Math.max(l.slotHigh, rounded);
      l.slotLow = Math.min(l.slotLow, rounded);
      if (l.moved) l.quote = null;
    }

    while (upcoming.length && upcoming[0]!.time <= now) {
      const h = upcoming.shift()!;
      news.unshift(h);
      freshNews.push(h);
    }
    if (news.length > MAX_NEWS) news.length = MAX_NEWS;
  }

  /** The slot's trades whose ticks have come, up to tick `j`. */
  function printUpTo(l: Live, j: number, detailed: boolean) {
    while (l.printed < l.prints.length && l.prints[l.printed]!.tick <= j) {
      const print = l.prints[l.printed]!;
      const [bid, ask] = touch(l, print.tick);
      const at = print.side === "buy" ? ask : bid;
      const trade = tradeOf(l, l.slot, l.printed, print, at);
      l.printed++;
      l.slotVolume += print.size;
      l.slotTurnover += print.size * at;
      l.slotHigh = Math.max(l.slotHigh, at);
      l.slotLow = Math.min(l.slotLow, at);
      if (l.inst.assetClass !== "fx") setLast(l, at);
      l.traded = true;
      if (detailed && l.trades) {
        l.trades.unshift(trade);
        if (l.trades.length > TAPE) l.trades.length = TAPE;
      }
    }
  }

  function setLast(l: Live, p: number) {
    if (p !== l.last) {
      l.tickDir = p > l.last ? 1 : -1;
      l.moved = true;
    }
    l.last = p;
  }

  // ---------- reading ----------

  const live = (symbol: string) => {
    const l = lives.get(symbol);
    if (!l) throw new Error(`Unknown instrument ${symbol}`);
    return l;
  };

  function quoteOf(l: Live): Quote {
    if (l.quote) return l.quote;
    const k = l.slot;
    const prevLevel = l.path.at[0]!;
    const prevClose = price(l, prevLevel);
    const volume = l.cum.volume[k]! + l.slotVolume;
    const high = Math.max(l.cum.high[k]!, l.slotHigh, l.last);
    const low = Math.min(l.cum.low[k]!, l.slotLow, l.last);
    const change = l.last - prevClose;
    l.quote = {
      symbol: l.inst.symbol,
      bid: l.bid,
      ask: l.ask,
      bidSize: l.bidSize,
      askSize: l.askSize,
      last: l.last,
      change,
      changePct: (change / prevClose) * 100,
      // Around the clock, a day opens where the last one closed.
      open: prevClose,
      high,
      low,
      prevClose,
      volume,
      vwap: volume ? (l.cum.turnover[k]! + l.slotTurnover) / volume : l.last,
      tickDir: l.tickDir,
      time: now,
      ...(isBond(l.inst) ? { yield: { pct: l.mid, changeBp: (l.mid - prevLevel) * 100 } } : {}),
    };
    return l.quote;
  }

  function tapeOf(l: Live): Trade[] {
    if (l.trades) return l.trades;
    const out: Trade[] = [];
    // The slot in progress, as far as it has printed, then the slots before it.
    l.prints.slice(0, l.printed).forEach((p, i) => {
      const [bid, ask] = touch(l, p.tick);
      out.unshift(tradeOf(l, l.slot, i, p, p.side === "buy" ? ask : bid));
    });
    for (let s = l.slot - 1; s >= Math.max(0, l.slot - TAPE_SLOTS) && out.length < TAPE; s--)
      out.push(...slotTrades(l, s).reverse());
    l.trades = out.slice(0, TAPE);
    return l.trades;
  }

  // Today's whole minutes, kept as they finish: they never change.
  const minuteBars = new Map<string, Bar[]>();
  function todayBars(l: Live): Bar[] {
    const k = l.slot;
    const whole = Math.floor(k / SLOTS_PER_MINUTE);
    let done = minuteBars.get(l.inst.symbol);
    if (!done) {
      done = [];
      minuteBars.set(l.inst.symbol, done);
    }
    if (done.length < whole)
      done.push(
        ...pathBars(
          model,
          l.inst,
          day,
          l.path,
          SLOTS_PER_MINUTE,
          whole * SLOTS_PER_MINUTE,
          done.length * SLOTS_PER_MINUTE,
        ),
      );
    // The minute in progress: its finished slots, and the slot in progress so far.
    const from = whole * SLOTS_PER_MINUTE;
    const [part] = from < k ? pathBars(model, l.inst, day, l.path, k - from, k, from) : [];
    const open = part?.open ?? price(l, l.path.at[from]!);
    const close = l.last;
    const current: Bar = {
      time: dayStart(day) + from * SLOT_MS,
      open,
      close,
      high: Math.max(part?.high ?? open, l.slotHigh, open, close),
      low: Math.min(part?.low ?? open, l.slotLow, open, close),
      volume: (part?.volume ?? 0) + l.slotVolume,
    };
    return [...done, current];
  }

  function barsOf(l: Live, range: Range): Bar[] {
    const today = todayBars(l);
    if (range === "1D") return today;
    if (range === "5D") {
      const before: Bar[] = [];
      for (let d = day - SLOTTED_DAYS; d < day; d++)
        before.push(...pathBars(model, l.inst, d, model.pathOf(l.inst, d), 30 * SLOTS_PER_MINUTE));
      return [...before, ...aggregate(today, 30 * MINUTE, dayStart(day))];
    }
    const q = quoteOf(l);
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

  const read = readWith({
    quote: (t) => quoteOf(live(t.symbol)),
    book: (t) => bookOf(live(t.symbol), now),
    trades: (t) => [...tapeOf(live(t.symbol))],
    bars: (t) => barsOf(live(t.symbol), t.range),
    news: ({ symbol }) => (symbol ? news.filter((h) => h.symbols.includes(symbol)) : [...news]),
    clock: () => now,
  });
  const hub = createTopicHub(read);

  /** Whether a topic has something new after this step. */
  function changed(t: Topic): boolean {
    switch (t.channel) {
      case "quote":
      case "bars":
        return live(t.symbol).moved || live(t.symbol).traded;
      case "book":
        return true; // sizes away from the touch change on their own
      case "trades":
        return live(t.symbol).traded;
      case "news":
        return freshNews.some((h) => !t.symbol || h.symbols.includes(t.symbol));
      case "clock":
        return true;
    }
  }

  function settle() {
    hub.notify(changed);
    freshNews = [];
  }

  moveTo(now, false);
  freshNews = [];

  return {
    instruments,
    instrument: (symbol) => lives.get(symbol)?.inst,
    now: () => now,
    snapshot: read,
    subscribe(topic, onData) {
      if (topic.channel !== "clock" && topic.channel !== "news") live(topic.symbol);
      return hub.add(topic, onData);
    },
    step(count = 1) {
      for (let i = 0; i < count; i++) {
        moveTo(now + tickMs, true);
        settle();
      }
    },
    run() {
      const timer = setInterval(() => {
        // The real clock: a tick at a time, or after the tab was in the background, straight to now.
        const t = Date.now();
        moveTo(t, t - now < tickMs * 8);
        settle();
      }, tickMs);
      return () => clearInterval(timer);
    },
  };
}
