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
import { isBond } from "../classes";
import { readWith, createTopicHub } from "../topics";
import type { MarketData, Quote, Topic, Trade } from "../types";
import { bookOf } from "./book";
import { dayOf, dayStart, SLOT_MS, SLOTS } from "./clock";
import { INSTRUMENTS, type SimInstrument } from "./instruments";
import { createLive, newSlot, round, type Live } from "./live";
import { createModel, indexLevel } from "./model";
import { createNewsFeed } from "./feed";
import { noise, STREAM } from "./random";
import {
  lastBefore,
  microOf,
  printed,
  printsOf,
  TAPE_SLOTS,
  touchAt,
  tradesOf,
  type SlotContext,
} from "./slot";
import { createTodayBars, totalsOf } from "./today";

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
  /** Follow the real clock until the returned function is called. */
  run(): () => void;
}

/** Recent trades kept for a tape. */
const TAPE = 200;

/** What one tick did to an instrument: its price changed; a trade printed. */
interface Tick {
  moved: boolean;
  traded: boolean;
}

export function createSimulator(options: SimulatorOptions = {}): Simulator {
  const seed = options.seed ?? 1;
  const tickMs = options.tickMs ?? 250;
  const TICKS = SLOT_MS / tickMs;
  if (!Number.isInteger(TICKS)) throw new RangeError("tickMs must divide 15,000");
  const instruments = options.instruments ?? INSTRUMENTS;
  const model = createModel(seed, instruments);
  const bars = createTodayBars(model);

  const lives = new Map(instruments.map((i) => [i.symbol, createLive(i)]));
  const all = [...lives.values()];
  const members = all.filter((l) => l.inst.assetClass !== "index");
  const indices = all.filter((l) => l.inst.assetClass === "index");
  const price = (l: Live, level: number) => model.priceOf(l.inst, level);

  let now = options.start ?? Date.now();
  let day = Number.NaN;
  /** The day's slots: what slot.ts needs of the market. */
  let ctx: SlotContext = { seed, day, ticks: TICKS, tickMs, model };
  const feed = createNewsFeed(model, instruments);
  /** What the last move changed: the instruments whose price moved or traded, and those that traded. */
  let changes = { moved: new Set<string>(), traded: new Set<string>() };

  // ---------- a day ----------

  function setDay(d: number) {
    day = d;
    ctx = { seed, day, ticks: TICKS, tickMs, model };
    model.pin(d);
    for (const l of all) {
      l.path = model.pathOf(l.inst, d);
      l.cum = totalsOf(model, l);
      l.slot = newSlot(-1);
    }
    bars.clear();
    feed.setDay(d, now);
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

    changes = { moved: new Set(), traded: new Set() };
    for (const l of members) note(l, tickMember(l, k, j, detailed));
    // An index after its members: its level is theirs.
    for (const l of indices) note(l, tickIndex(l, k));
    feed.advance(now);
  }

  /** Slot `k` begins. `jumped`: the slots between weren't ticked through, so the tape and the last are made again. */
  function enterSlot(l: Live, k: number, jumped: boolean) {
    l.slot = newSlot(k, microOf(ctx, l, k), printsOf(ctx, l, k));
    if (!jumped) return;
    l.trades = null;
    l.last = lastBefore(ctx, l, k) ?? price(l, l.slot.micro[0]!);
  }

  /** A member at tick `j` of slot `k`: a tick on from the last, or a jump to it. */
  function tickMember(l: Live, k: number, j: number, detailed: boolean): Tick {
    const tick: Tick = { moved: false, traded: false };
    const next = detailed && l.slot.k !== -1 && k === l.slot.k + 1;
    // A tick on into the next slot: the last slot's late trades print first.
    if (next) printUpTo(l, TICKS - 1, detailed, tick);
    if (l.slot.k !== k) enterSlot(l, k, !next);
    const before = l.mid;
    l.mid = l.slot.micro[j]!;
    const [bid, ask] = touchAt(ctx, l, l.slot.micro, j);
    if (bid !== l.bid || ask !== l.ask || l.mid !== before) tick.moved = true;
    l.bid = bid;
    l.ask = ask;
    const lots = (x: number) => Math.max(1, Math.round(x / l.lot)) * l.lot;
    l.bidSize = lots(l.size * (2 + 4 * noise(seed, STREAM.bidSize, l.h, day, k, j)));
    l.askSize = lots(l.size * (2 + 4 * noise(seed, STREAM.askSize, l.h, day, k, j)));
    const p = price(l, l.mid);
    l.slot.high = Math.max(l.slot.high, p);
    l.slot.low = Math.min(l.slot.low, p);

    printUpTo(l, j, detailed, tick);
    if (l.lastIsMid) setLast(l, round(p, l.inst.decimals), tick);
    return tick;
  }

  /** An index in slot `k`, at its members' levels now. */
  function tickIndex(l: Live, k: number): Tick {
    if (l.slot.k !== k) l.slot = newSlot(k);
    const level = indexLevel(l.inst, model.membersOf(l.inst), (m) => lives.get(m.inst.symbol)!.mid);
    const rounded = round(level, l.inst.decimals);
    const tick: Tick = { moved: rounded !== l.last, traded: false };
    l.mid = level;
    l.bid = l.ask = rounded;
    if (tick.moved) setLast(l, rounded, tick);
    l.slot.high = Math.max(l.slot.high, rounded);
    l.slot.low = Math.min(l.slot.low, rounded);
    return tick;
  }

  /** The slot's trades whose ticks have come, up to tick `j`. */
  function printUpTo(l: Live, j: number, detailed: boolean, tick: Tick) {
    while (l.slot.printed < l.slot.prints.length && l.slot.prints[l.slot.printed]!.tick <= j) {
      const print = l.slot.prints[l.slot.printed]!;
      const trade = printed(ctx, l, l.slot.micro, l.slot.k, l.slot.printed, print);
      const at = trade.price;
      l.slot.printed++;
      l.slot.volume += print.size;
      l.slot.turnover += print.size * at;
      l.slot.high = Math.max(l.slot.high, at);
      l.slot.low = Math.min(l.slot.low, at);
      if (!l.lastIsMid) setLast(l, at, tick);
      tick.traded = true;
      if (detailed && l.trades) {
        l.trades.unshift(trade);
        if (l.trades.length > TAPE) l.trades.length = TAPE;
      }
    }
  }

  function setLast(l: Live, p: number, tick: Tick) {
    if (p !== l.last) {
      l.tickDir = p > l.last ? 1 : -1;
      tick.moved = true;
    }
    l.last = p;
  }

  /** What `tick` did to `l`: its quote is made again when it is next read, and its topics are told. */
  function note(l: Live, tick: Tick) {
    if (tick.moved || tick.traded) {
      l.quote = null;
      changes.moved.add(l.inst.symbol);
    }
    if (tick.traded) changes.traded.add(l.inst.symbol);
  }

  // ---------- reading ----------

  const live = (symbol: string) => {
    const l = lives.get(symbol);
    if (!l) throw new Error(`Unknown instrument ${symbol}`);
    return l;
  };

  function quoteOf(l: Live): Quote {
    if (l.quote) return l.quote;
    const { k } = l.slot;
    const prevLevel = l.path.at[0]!;
    const prevClose = price(l, prevLevel);
    const volume = l.cum.volume[k]! + l.slot.volume;
    const high = Math.max(l.cum.high[k]!, l.slot.high, l.last);
    const low = Math.min(l.cum.low[k]!, l.slot.low, l.last);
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
      vwap: volume ? (l.cum.turnover[k]! + l.slot.turnover) / volume : l.last,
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
    l.slot.prints.slice(0, l.slot.printed).forEach((p, i) => {
      out.unshift(printed(ctx, l, l.slot.micro, l.slot.k, i, p));
    });
    for (let s = l.slot.k - 1; s >= Math.max(0, l.slot.k - TAPE_SLOTS) && out.length < TAPE; s--)
      out.push(...tradesOf(ctx, l, s).reverse());
    l.trades = out.slice(0, TAPE);
    return l.trades;
  }

  const read = readWith({
    quote: (t) => quoteOf(live(t.symbol)),
    book: (t) => bookOf(live(t.symbol), now),
    trades: (t) => [...tapeOf(live(t.symbol))],
    bars: (t) => {
      const l = live(t.symbol);
      return bars.barsOf(l, t.range, day, () => quoteOf(l));
    },
    news: ({ symbol }) => feed.headlines(symbol),
    clock: () => now,
  });
  const hub = createTopicHub(read);

  /** Whether a topic has something new after this step. */
  function changed(t: Topic): boolean {
    switch (t.channel) {
      case "quote":
      case "bars":
        return changes.moved.has(t.symbol);
      case "book":
        return true; // sizes away from the touch change on their own
      case "trades":
        return changes.traded.has(t.symbol);
      case "news":
        return feed.fresh(t.symbol);
      case "clock":
        return true;
    }
  }

  function settle() {
    hub.notify(changed);
    feed.settle();
  }

  moveTo(now, false);
  feed.settle();

  return {
    instruments,
    instrument: (symbol) => lives.get(symbol)?.inst,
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
