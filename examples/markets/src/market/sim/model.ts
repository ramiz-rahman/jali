/**
 * The made-up markets' prices as a fixed function of time: every load, tab and visitor sees the same price at the
 * same moment, and each day's close is the next day's previous close (clock.ts has the calendar).
 *
 *  - A day's close (`closeOf`) walks from the anchor day, both ways. A day's move is the market's, its sector's (for a
 *    bond the curve's, for a currency the dollar's) and its own. Now and then a share has a news day (`newsDayOf`), and
 *    a data release moves rates, the dollar and shares by its surprise (calendar.ts).
 *  - Within a day (`pathOf`), the level at every 15-second slot: a walk on the same factors, livelier in the busy
 *    hours, with the news and the releases at their times, bent to end at the day's close.
 *  - An index is its members, weighted by market value on the anchor day.
 *
 * A level is a price, except a bond's, which is its yield in %: `priceOf` turns one into the other.
 */
import { isBond } from "../classes";
import type { Bond, Index } from "../types";
import { ANCHOR_DAY, SLOTS, YEAR_DAYS } from "./clock";
import { eventsOn, IMPACT, type MarketEvent } from "./calendar";
import { bondPrice, type SimInstrument } from "./instruments";
import { createRandom, gaussAt, hash, noise, seedOf, STREAM } from "./random";

export type Member = Exclude<SimInstrument, Index>;
/** One of an index's members, with its weight at the anchor. */
export interface Weighted {
  inst: Member;
  weight: number;
}

/** An index's level from its members' (`levelOf`): their moves from the anchor, weighted, on the index's own. */
export const indexLevel = <M extends Weighted>(
  index: Pick<Index, "prevClose">,
  members: readonly M[],
  levelOf: (m: M) => number,
): number =>
  index.prevClose * members.reduce((s, m) => s + (m.weight * levelOf(m)) / m.inst.prevClose, 0);

/** How much of a share's move is the market's, its sector's and its own: shares in one sector move together more. */
const BETA = { market: 0.55, sector: 0.4, own: Math.sqrt(1 - 0.55 ** 2 - 0.4 ** 2) };
/** A share's drift: about 5% a year. */
const DRIFT = 0.05 / YEAR_DAYS;
/** A share's chance of a news day: across 40 shares, two or three a day. */
const NEWS_DAY = 0.06;

/** How busy each slot of the day is, UTC: quiet overnight, busier in Europe's morning, busiest while New York trades,
 *  with a burst at New York's open and close. 1 on average. */
export const SHAPE: Float64Array = /* @__PURE__ */ (() => {
  const raw = new Float64Array(SLOTS);
  const rise = (h: number, at: number) => 1 / (1 + Math.exp(-(h - at) / 0.4));
  for (let k = 0; k < SLOTS; k++) {
    const h = (k / SLOTS) * 24;
    const europe = rise(h, 7) * (1 - rise(h, 16.5));
    const york = rise(h, 13.5) * (1 - rise(h, 20));
    raw[k] =
      0.25 +
      0.55 * europe +
      1.25 * york +
      0.9 * Math.exp(-(((h - 13.6) / 0.35) ** 2)) +
      0.6 * Math.exp(-(((h - 19.9) / 0.3) ** 2));
  }
  const mean = raw.reduce((s, x) => s + x, 0) / SLOTS;
  return raw.map((x) => x / mean);
})();

/** A share's news day: when its news lands (between 07:00 and 21:00 UTC), and the jump in its log price. */
export interface NewsDay {
  slot: number;
  size: number;
}

/** Where a bond sits on the curve, for the slope: −1 at the front, +1 at the long end. */
const slopeOf = (maturity: number) =>
  Math.max(-1, Math.min(1, Math.log(maturity / 5) / Math.log(6)));
/** How much of a release reaches a bond: the front end most. */
const frontOf = (maturity: number) => 1 / (1 + 0.06 * Math.max(0, maturity - 2));
/** A bond's daily yield move in %: its table's figure is in bp a trading day, spread here over every day. */
const yieldDay = (b: Bond) => (b.vol * Math.sqrt(252 / YEAR_DAYS)) / 100;
/** A share's or a currency's daily volatility. */
const dayVol = (vol: number) => vol / Math.sqrt(YEAR_DAYS);

/** Typical daily volume, in the units the instrument trades in. */
export function dailyVolume(inst: Member): number {
  const own = 0.6 + 0.8 * noise(STREAM.turnover, hash(inst.symbol));
  switch (inst.assetClass) {
    case "equity":
      // About 0.4% of the shares change hands a day.
      return inst.shares * 0.004 * own;
    case "fx":
      return (FX_VOLUME[inst.symbol] ?? 3e9) * (0.85 + 0.3 * own);
    case "govt":
      return (GOVT_VOLUME[inst.symbol] ?? 4e9) * (0.85 + 0.3 * own);
    case "corp":
      return 1.5e8 * own;
  }
}
/** The busiest pairs trade most: in the base currency. */
const FX_VOLUME: Record<string, number> = {
  EURUSD: 1.2e10,
  USDJPY: 9e9,
  GBPUSD: 6e9,
  AUDUSD: 4e9,
  USDCAD: 3.5e9,
  USDCHF: 2.5e9,
};
/** The ten-year trades most, then the two-year: face value. */
const GOVT_VOLUME: Record<string, number> = {
  GOV3M: 4e9,
  GOV2Y: 6e9,
  GOV5Y: 5e9,
  GOV10Y: 8e9,
  GOV30Y: 2.5e9,
};

export interface DayPath {
  /** The level at the start of each slot, and the day's close last: SLOTS + 1 values. */
  at: Float64Array;
  /** Each slot's highest and lowest level, around its two ends. */
  hi: Float64Array;
  lo: Float64Array;
  /** Each slot's volume. */
  volume: Float64Array;
}

export interface Model {
  readonly seed: number;
  /** The level at the end of `day`: the next day's previous close. */
  closeOf(inst: SimInstrument, day: number): number;
  /** `day`, slot by slot. Kept for the pinned day, and for a few days asked for lately. */
  pathOf(inst: SimInstrument, day: number): DayPath;
  /** The day the market is on: its paths are kept for as long as it is. */
  pin(day: number): void;
  /** A share's news day, if `day` is one. */
  newsDayOf(inst: SimInstrument, day: number): NewsDay | undefined;
  /** An index's members, with their weights at the anchor; none for anything else. */
  membersOf(inst: SimInstrument): readonly Weighted[];
  /** A level as a price: a bond's yield as its price per 100. */
  priceOf(inst: SimInstrument, level: number): number;
  /** A slot's spread of levels as prices, low first: a higher yield is a lower price. */
  priceRange(inst: SimInstrument, lo: number, hi: number): [number, number];
  /** One slot's volatility, in level units at level `at`: for a live tick's size. */
  slotVol(inst: SimInstrument, slot: number, at: number): number;
  /** What a release moves: a share's log price, a bond's yield in %, a pair's log rate. */
  eventMove(inst: SimInstrument, e: MarketEvent): number;
}

export function createModel(seed: number, instruments: readonly SimInstrument[]): Model {
  const bySymbol = new Map(instruments.map((i) => [i.symbol, i]));
  const anchorLevel = (inst: Member) => (isBond(inst) ? inst.prevYield : inst.prevClose);

  // An index's members, weighted by market value at the anchor.
  const weightsOf = (index: Index) => {
    const ms = index.members.flatMap((s) => {
      const m = bySymbol.get(s);
      return m && m.assetClass !== "index" ? [m] : [];
    });
    const cap = (m: Member) => m.prevClose * (m.assetClass === "equity" ? m.shares : 1);
    const total = ms.reduce((s, m) => s + cap(m), 0);
    return ms.map((m) => ({ inst: m, weight: cap(m) / total }));
  };
  const weights = new Map(
    instruments.flatMap((i) => (i.assetClass === "index" ? [[i.symbol, weightsOf(i)]] : [])),
  ) as Map<string, Weighted[]>;

  function newsDayOf(inst: SimInstrument, day: number): NewsDay | undefined {
    if (inst.assetClass !== "equity") return undefined;
    const h = hash(inst.symbol);
    if (noise(seed, STREAM.news, h, day) >= NEWS_DAY) return undefined;
    const size = 0.015 + 0.022 * Math.abs(gaussAt(seed, STREAM.newsSize, h, day));
    const up = noise(seed, STREAM.newsSide, h, day) < 0.52;
    const slot = Math.floor((7 / 24 + noise(seed, STREAM.newsAt, h, day) * (14 / 24)) * SLOTS);
    return { slot, size: up ? size : -size };
  }

  function eventMove(inst: SimInstrument, e: MarketEvent): number {
    const k = IMPACT[e.kind];
    switch (inst.assetClass) {
      case "equity":
        return (-e.surprise * k.shares) / 100;
      case "govt":
      case "corp": {
        // An auction moves the ten-year most; the rest, the front end.
        const reach =
          e.kind === "auction"
            ? Math.exp(-(((inst.maturity - 10) / 8) ** 2))
            : frontOf(inst.maturity);
        return (e.surprise * k.bp * reach) / 100;
      }
      case "fx":
        return ((inst.base === "USD" ? 1 : -1) * e.surprise * k.usd) / 100;
      case "index":
        return 0;
    }
  }

  /** Day `day`'s move: a log return, or for a bond its yield's change in %. */
  function dayMove(inst: Member, day: number): number {
    const own = gaussAt(seed, STREAM.own, hash(inst.symbol), day);
    const events = eventsOn(seed, day).reduce((s, e) => s + eventMove(inst, e), 0);
    switch (inst.assetClass) {
      case "equity": {
        const factors =
          BETA.market * gaussAt(seed, STREAM.market, day) +
          BETA.sector * gaussAt(seed, STREAM.sector, hash(inst.sector), day) +
          BETA.own * own;
        return dayVol(inst.vol) * factors + DRIFT + (newsDayOf(inst, day)?.size ?? 0) + events;
      }
      case "govt":
      case "corp": {
        const factors =
          0.8 * gaussAt(seed, STREAM.level, day) +
          0.4 * slopeOf(inst.maturity) * gaussAt(seed, STREAM.slope, day) +
          0.45 * own;
        return yieldDay(inst) * factors + events;
      }
      case "fx": {
        const usd = inst.base === "USD" ? 1 : -1;
        return (
          dayVol(inst.vol) * (0.6 * usd * gaussAt(seed, STREAM.dollar, day) + 0.8 * own) + events
        );
      }
    }
  }

  // ---------- closes ----------

  // Each member's closes, from day `from` on: they grow either way as days further from the anchor are asked for.
  const closes = new Map<string, { from: number; levels: number[] }>();
  const apply = (inst: Member, level: number, move: number) =>
    isBond(inst) ? level + move : level * Math.exp(move);
  const undo = (inst: Member, level: number, move: number) =>
    isBond(inst) ? level - move : level / Math.exp(move);

  function memberClose(inst: Member, day: number): number {
    let c = closes.get(inst.symbol);
    if (!c) {
      c = { from: ANCHOR_DAY - 1, levels: [anchorLevel(inst)] };
      closes.set(inst.symbol, c);
    }
    while (day >= c.from + c.levels.length) {
      const d = c.from + c.levels.length;
      c.levels.push(apply(inst, c.levels[c.levels.length - 1]!, dayMove(inst, d)));
    }
    while (day < c.from) {
      c.levels.unshift(undo(inst, c.levels[0]!, dayMove(inst, c.from)));
      c.from--;
    }
    return c.levels[day - c.from]!;
  }

  function closeOf(inst: SimInstrument, day: number): number {
    if (inst.assetClass !== "index") return memberClose(inst, day);
    return indexLevel(inst, weights.get(inst.symbol)!, (m) => memberClose(m.inst, day));
  }

  // ---------- a day, slot by slot ----------

  // The factors every member shares, slot by slot, for each day asked for.
  const sharedDays = new Map<number, Map<number, Float64Array>>();
  function shared(day: number, factor: number): Float64Array {
    let days = sharedDays.get(day);
    if (!days) {
      days = new Map();
      sharedDays.set(day, days);
      // Today and the four days a 5-day chart shows are enough to keep.
      if (sharedDays.size > 8) sharedDays.delete(sharedDays.keys().next().value!);
    }
    let xs = days.get(factor);
    if (!xs) {
      const r = createRandom(seedOf(seed, STREAM.shared, factor, day));
      xs = new Float64Array(SLOTS).map(() => r.gauss());
      days.set(factor, xs);
    }
    return xs;
  }

  function slotVol(inst: SimInstrument, slot: number, at: number): number {
    const busy = Math.sqrt(SHAPE[slot % SLOTS]!) / Math.sqrt(SLOTS);
    switch (inst.assetClass) {
      case "equity":
      case "fx":
        return dayVol(inst.vol) * busy * at;
      case "govt":
      case "corp":
        return yieldDay(inst) * busy;
      case "index":
        return dayVol(0.18) * busy * at;
    }
  }

  function memberPath(inst: Member, day: number): DayPath {
    const h = hash(inst.symbol);
    const prev = memberClose(inst, day - 1);
    const close = memberClose(inst, day);
    const r = createRandom(seedOf(seed, STREAM.path, h, day));
    const news = newsDayOf(inst, day);
    const events = eventsOn(seed, day);
    const bond = isBond(inst);
    const sd =
      inst.assetClass === "equity" || inst.assetClass === "fx" ? dayVol(inst.vol) : yieldDay(inst);
    const [f1, f2, b1, b2, b3] =
      inst.assetClass === "equity"
        ? [
            shared(day, 1),
            shared(day, 100 + (hash(inst.sector) % 997)),
            BETA.market,
            BETA.sector,
            BETA.own,
          ]
        : bond
          ? [shared(day, 2), shared(day, 3), 0.8, 0.4 * slopeOf(inst.maturity), 0.45]
          : [shared(day, 4), shared(day, 4), 0.6 * (inst.base === "USD" ? 1 : -1), 0, 0.8];

    // The walk, in log price (a bond: yield), with its own draws kept for the volume.
    const walk = new Float64Array(SLOTS + 1);
    const own = new Float64Array(SLOTS);
    for (let k = 0; k < SLOTS; k++) {
      own[k] = r.gauss();
      let step =
        (sd * Math.sqrt(SHAPE[k]!) * (b1 * f1[k]! + b2 * f2[k]! + b3 * own[k]!)) / Math.sqrt(SLOTS);
      if (news?.slot === k) step += news.size;
      for (const e of events) if (e.slot === k) step += eventMove(inst, e);
      walk[k + 1] = walk[k]! + step;
    }
    // Bent to end at the day's close: the factors keep their shape, the day lands where the days say.
    const target = bond ? close - prev : Math.log(close / prev);
    const miss = walk[SLOTS]! - target;
    const at = new Float64Array(SLOTS + 1);
    for (let k = 0; k <= SLOTS; k++) {
      const x = walk[k]! - (k / SLOTS) * miss;
      at[k] = bond ? prev + x : prev * Math.exp(x);
    }
    at[SLOTS] = close;

    const hi = new Float64Array(SLOTS);
    const lo = new Float64Array(SLOTS);
    const volume = new Float64Array(SLOTS);
    const perSlot = dailyVolume(inst) / SLOTS;
    for (let k = 0; k < SLOTS; k++) {
      const a = at[k]!;
      const b = at[k + 1]!;
      const band = (sd * Math.sqrt(SHAPE[k]!) * 0.7 * Math.abs(r.gauss())) / Math.sqrt(SLOTS);
      hi[k] = bond ? Math.max(a, b) + band : Math.max(a, b) * Math.exp(band);
      lo[k] = bond ? Math.min(a, b) - band : Math.min(a, b) * Math.exp(-band);
      // Busier when the price moves, and for a while after news or a release.
      let burst = 1;
      if (news && k >= news.slot) burst += 10 * Math.exp(-(k - news.slot) / 80);
      for (const e of events)
        if (k >= e.slot && eventMove(inst, e) !== 0) burst += 6 * Math.exp(-(k - e.slot) / 60);
      volume[k] =
        (perSlot *
          SHAPE[k]! *
          Math.exp(0.5 * r.gauss() - 0.125) *
          (1 + 1.2 * Math.abs(own[k]!)) *
          burst) /
        1.96;
    }
    return { at, hi, lo, volume };
  }

  function indexPath(index: Index, day: number): DayPath {
    const ws = weights.get(index.symbol)!.map((m) => ({ ...m, path: pathOf(m.inst, day) }));
    const at = new Float64Array(SLOTS + 1);
    const hi = new Float64Array(SLOTS);
    const lo = new Float64Array(SLOTS);
    const volume = new Float64Array(SLOTS);
    for (let k = 0; k <= SLOTS; k++) at[k] = indexLevel(index, ws, (m) => m.path.at[k]!);
    for (let k = 0; k < SLOTS; k++) {
      // Members don't all peak at once: an index's range is narrower than theirs.
      let reach = 0;
      let vol = 0;
      for (const m of ws) {
        reach += m.weight * (m.path.hi[k]! / Math.max(m.path.at[k]!, m.path.at[k + 1]!) - 1);
        vol += m.path.volume[k]!;
      }
      hi[k] = Math.max(at[k]!, at[k + 1]!) * (1 + reach * 0.5);
      lo[k] = Math.min(at[k]!, at[k + 1]!) * (1 - reach * 0.5);
      volume[k] = vol;
    }
    return { at, hi, lo, volume };
  }

  // Kept: every instrument's today (`pin`), and the days charts asked for lately (a 5-day chart: four).
  let pinned = Number.NaN;
  const today = new Map<string, DayPath>();
  const recent = new Map<string, DayPath>();
  function pathOf(inst: SimInstrument, day: number): DayPath {
    const key = `${inst.symbol}:${day}`;
    const kept = day === pinned ? today : recent;
    let p = kept.get(key);
    if (!p) {
      p = inst.assetClass === "index" ? indexPath(inst, day) : memberPath(inst, day);
      kept.set(key, p);
      if (recent.size > instruments.length * 5) recent.delete(recent.keys().next().value!);
    }
    return p;
  }
  function pin(day: number) {
    if (day === pinned) return;
    pinned = day;
    for (const [key, p] of today) recent.set(key, p);
    today.clear();
    // A Map can lose the entry being visited: the rest still come.
    for (const [key, p] of recent)
      if (key.endsWith(`:${day}`)) {
        today.set(key, p);
        recent.delete(key);
      }
  }

  const priceOf = (inst: SimInstrument, level: number) =>
    isBond(inst) ? bondPrice(level, inst.coupon, inst.maturity) : level;

  return {
    seed,
    closeOf,
    pathOf,
    newsDayOf,
    membersOf: (inst) => weights.get(inst.symbol) ?? [],
    pin,
    priceOf,
    priceRange: (inst, lo, hi) =>
      isBond(inst) ? [priceOf(inst, hi), priceOf(inst, lo)] : [lo, hi],
    slotVol,
    eventMove,
  };
}

/** A past day's high and low when its slots aren't worked out: a wick each side, fixed by the day. */
export function wickOf(
  seed: number,
  inst: SimInstrument,
  day: number,
  sd: number,
): [number, number] {
  const h = hash(inst.symbol);
  return [
    Math.abs(gaussAt(seed, STREAM.wick, h, day, 1)) * sd * 0.6,
    Math.abs(gaussAt(seed, STREAM.wick, h, day, 2)) * sd * 0.6,
  ];
}

/** A past day's volume, fixed by the day: busier on a news day. */
export function dayVolumeOf(model: Model, inst: SimInstrument, day: number): number {
  // An index's is its members'.
  if (inst.assetClass === "index")
    return model.membersOf(inst).reduce((s, m) => s + dayVolumeOf(model, m.inst, day), 0);
  const base =
    dailyVolume(inst) *
    Math.exp(0.3 * gaussAt(model.seed, STREAM.dayVolume, hash(inst.symbol), day));
  return model.newsDayOf(inst, day) ? base * 3 : base;
}

/** A level's daily volatility, in price terms: for a past day's wick. */
export function daySpread(inst: SimInstrument): number {
  switch (inst.assetClass) {
    case "equity":
    case "fx":
      return dayVol(inst.vol);
    case "govt":
    case "corp":
      // A yield's move times roughly its duration.
      return (Math.min(inst.maturity * 0.85, 18) * yieldDay(inst)) / 100;
    case "index":
      return dayVol(0.18);
  }
}
