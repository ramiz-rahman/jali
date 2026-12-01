/**
 * A day's headlines, worked out from the day itself, so every tab and reload shows the same news at the same times:
 *
 *  - a share's news day, as its price jumps (model.ts), in the direction it went;
 *  - a few company announcements that don't move the price;
 *  - the data releases (calendar.ts): a preview the day before and that morning, and the result as it lands, in the
 *    direction of its surprise, with the move it made;
 *  - the market as it stands, a few times a day, written from the prices then and named for the session trading it
 *    (the busy hours follow Europe's and New York's, model.ts `SHAPE`); on Fridays, the week so far.
 *
 * No headline is used twice in a day, and no company has two announcements in one.
 */
import { DAY_MS, MINUTE } from "../bars";
import { isBond } from "../classes";
import type { Equity, Headline } from "../types";
import { dayStart, SLOT_MS, SLOTS, SLOTS_PER_MINUTE } from "./clock";
import { eventsOn, KINDS, nextEvent, RELEASES, type EventKind, type MarketEvent } from "./calendar";
import { BENCHMARKS, type SimInstrument } from "./instruments";
import { dollarSide, type NewsDay } from "./dynamics";
import type { Model } from "./model";
import { createRandom, seedOf, STREAM, type Random } from "./random";

/** A headline before the market numbers it. */
export type HeadlineDraft = Omit<Headline, "id" | "time">;
export interface Dated {
  time: number;
  draft: HeadlineDraft;
  /** Its number within the day: its section's, then its place there, the same whichever sections the day has. */
  key: number;
}

const SOURCES = ["Meridian Wire", "Desk Notes", "Ledger Daily", "Market Brief"];

/** Headlines a section can number: more than any section makes in a day. */
export const SECTION = 1000;

/** How a sector is named in a sentence. */
const SECTOR_WORDS: Record<string, string> = {
  Technology: "technology shares",
  Financials: "financials",
  "Health care": "health care shares",
  Energy: "energy shares",
  Consumer: "consumer shares",
  Industrials: "industrials",
};

const UP = [
  (n: string) => `${n} jumps as orders beat forecasts`,
  (n: string) => `${n} rises after analysts lift their target`,
  (n: string) => `${n} climbs on talk of a larger buyback`,
  (n: string) => `${n} gains after winning a multi-year contract`,
  (n: string) => `${n} surges as results beat forecasts`,
];
const DOWN = [
  (n: string) => `${n} slides after cutting its outlook`,
  (n: string) => `${n} falls as a key customer delays orders`,
  (n: string) => `${n} drops after a broker downgrade`,
  (n: string) => `${n} weakens on margin worries`,
  (n: string) => `${n} slumps as results miss forecasts`,
];

/** Announcements that don't move the price, each with its one more sentence. */
const ANNOUNCEMENTS: ((n: Equity, other: Equity, r: Random) => [string, string])[] = [
  (c) => [
    `${c.name} names a new chief financial officer`,
    `The appointment takes effect next quarter. ${c.symbol} kept its guidance.`,
  ],
  (c) => [
    `${c.name} to hold an investor day next month`,
    "Management is expected to update its medium-term targets.",
  ],
  (c, o, r) => [
    `${c.name} and ${o.name} agree a supply partnership`,
    `Terms were not disclosed. The deal runs for ${r.int(3, 7)} years.`,
  ],
  (c, _, r) => [
    `${c.name} raises its dividend by ${r.int(4, 12)}%`,
    "The board also extended its share buyback programme.",
  ],
  (c) => [
    `${c.name} completes a small acquisition`,
    "The deal, for an undisclosed sum, adds to earnings from next year, the company said.",
  ],
  (c, _, r) => [
    `${c.name} prices a ${r.pick([5, 7, 10])}-year bond sale`,
    `Orders were about ${r.int(2, 4)} times the amount offered.`,
  ],
  (c) => [
    `${c.name} appoints a new chair`,
    "The outgoing chair will stay on the board until the annual meeting.",
  ],
  (c, _, r) => [
    `${c.name} plans to cut ${r.int(3, 8)}% of its workforce`,
    "The company expects the savings to show in next year's results.",
  ],
];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekdayOf = (day: number) => WEEKDAYS[new Date(day * DAY_MS).getUTCDay()]!;
const isFriday = (day: number) => new Date(day * DAY_MS).getUTCDay() === 5;

/** "0.6%", "1.2%": a change in %, unsigned. */
const pct = (x: number) => `${Math.abs(x).toFixed(1)}%`;
const bp = (x: number) => `${Math.abs(Math.round(x))}bp`;
const at = (day: number, h: number, m = 0) => dayStart(day) + (h * 60 + m) * MINUTE;

/** What a day's news needs of the market: its instruments and prices. */
export interface NewsSource {
  model: Model;
  instruments: readonly SimInstrument[];
}

/** One day's news as it is written: the market, the day's draws, and its prices then. */
interface Desk {
  model: Model;
  day: number;
  r: Random;
  instruments: readonly SimInstrument[];
  equities: Equity[];
  bySymbol: Map<string, SimInstrument>;
  /** A headline at `time`; its source is the section's next draw. */
  dated(time: number, title: string, body: string, symbols: string[]): Dated;
  /** `inst`'s price at `slot` of the day, and its change since yesterday's close, in %. */
  price(inst: SimInstrument, slot: number): number;
  change(inst: SimInstrument, slot: number): number;
}

/** A share's news day, and the share. */
type Move = NewsDay & { inst: Equity };

/** `day`'s headlines, oldest first. `wraps`: the day's market reports too, which need its slots (model.pathOf). */
export function newsOf({ model, instruments }: NewsSource, day: number, wraps: boolean): Dated[] {
  const price = (inst: SimInstrument, slot: number) =>
    model.priceOf(inst, model.pathOf(inst, day).at[slot]!);
  const prev = (inst: SimInstrument) => model.priceOf(inst, model.closeOf(inst, day - 1));
  const equities = instruments.filter((i): i is Equity => i.assetClass === "equity");
  const bySymbol = new Map(instruments.map((i) => [i.symbol, i]));
  /** Section `section`'s desk: its own stream and its own numbering, so a section left out (yesterday's market
   *  reports) moves no other section's headlines, their ids or their sources. */
  const deskOf = (section: number): Desk => {
    const r = createRandom(seedOf(model.seed, STREAM.headlines, day, section));
    let n = 0;
    return {
      model,
      day,
      r,
      instruments,
      equities,
      bySymbol,
      dated: (time, title, body, symbols) => ({
        time,
        draft: { title, body, source: r.pick(SOURCES), symbols },
        key: section * SECTION + n++,
      }),
      price,
      change: (inst, slot) => (price(inst, slot) / prev(inst) - 1) * 100,
    };
  };
  const moves = equities
    .flatMap((inst) => {
      const n = model.newsDayOf(inst, day);
      return n ? [{ inst, ...n }] : [];
    })
    .sort((a, b) => a.slot - b.slot);
  return [
    ...newsDayHeadlines(deskOf(0), moves),
    ...announcements(deskOf(1), moves),
    ...releaseHeadlines(deskOf(2)),
    ...(wraps ? marketWraps(deskOf(3)) : []),
    ...closingReport(deskOf(4)),
  ]
    .filter((d) => d.time < dayStart(day) + SLOTS * SLOT_MS)
    .sort((a, b) => a.time - b.time);
}

/** Each share's news day, as its price jumps, never the same line twice in a day. */
function newsDayHeadlines({ day, r, dated }: Desk, moves: readonly Move[]): Dated[] {
  let ups = r.int(0, UP.length - 1);
  let downs = r.int(0, DOWN.length - 1);
  return moves.map((m) => {
    const title =
      m.size > 0 ? UP[ups++ % UP.length]!(m.inst.name) : DOWN[downs++ % DOWN.length]!(m.inst.name);
    const size = (Math.exp(Math.abs(m.size)) - 1) * 100;
    return dated(
      dayStart(day) + (m.slot + 2) * SLOT_MS,
      title,
      `${m.inst.symbol} moved about ${pct(size)} within minutes; volume is running at several times its usual pace.`,
      [m.inst.symbol],
    );
  });
}

/** A handful of companies' announcements: none with a news day, each line once. */
function announcements({ day, r, equities, dated }: Desk, moves: readonly Move[]): Dated[] {
  const quiet = equities.filter((e) => !moves.some((m) => m.inst === e));
  const order = shuffle([...ANNOUNCEMENTS.keys()], r);
  const count = 4 + r.int(0, 3);
  const picked = shuffle(quiet, r).slice(0, count);
  return picked.map((company, i) => {
    const other = r.pick(equities.filter((e) => e.sector !== company.sector));
    const [title, body] = ANNOUNCEMENTS[order[i % order.length]!]!(company, other, r);
    const time = at(day, 6) + Math.floor(r.next() * 16 * 60) * MINUTE;
    const symbols = title.includes(other.name) ? [company.symbol, other.symbol] : [company.symbol];
    return dated(time, title, body, symbols);
  });
}

/** The releases: previews the afternoon before and that morning, then the result as it lands. */
function releaseHeadlines({ model, day, bySymbol, dated }: Desk): Dated[] {
  const out: Dated[] = [];
  for (const kind of KINDS.filter((k) => RELEASES[k].previewDayBefore)) {
    const e = nextEvent(model.seed, day + 1, kind);
    if (e?.day === day + 1)
      out.push(
        dated(at(day, 16), ...preview(kind, `${weekdayOf(e.day)}'s`), RELEASES[kind].symbols),
      );
  }
  for (const e of eventsOn(model.seed, day)) {
    const { symbols } = RELEASES[e.kind];
    out.push(dated(at(day, 7), ...preview(e.kind, "today's"), symbols));
    out.push(dated(dayStart(day) + (e.slot + 2) * SLOT_MS, ...result(e, model, bySymbol), symbols));
  }
  return out;
}

const slotAt = (h: number, m = 0) => (h * 60 + m) * SLOTS_PER_MINUTE;

/** The market as it stands, a few times a day, from its prices then; on a Friday, the week so far. */
function marketWraps(desk: Desk): Dated[] {
  const { model, day, bySymbol, dated } = desk;
  const index = bySymbol.get(BENCHMARKS.index);
  if (!index) return [];
  const out = [
    rates(desk, slotAt(8), "Europe opens"),
    dollar(desk, slotAt(8, 5)),
    shares(desk, index, slotAt(12, 30), "European trade"),
    shares(desk, index, slotAt(16, 30), "New York trade"),
    rates(desk, slotAt(16, 35), "New York trade"),
    shares(desk, index, slotAt(21), "After New York's close"),
  ];
  if (isFriday(day)) {
    const week =
      (desk.price(index, slotAt(20)) / model.priceOf(index, model.closeOf(index, day - 7)) - 1) *
      100;
    out.push(
      dated(
        at(day, 20),
        `${index.name} set for a weekly ${week >= 0 ? "gain" : "loss"} of ${pct(week)}`,
        "The index is on course for its close against last Friday's.",
        [index.symbol],
      ),
    );
  }
  return out.filter((d): d is Dated => d !== undefined);
}

/** The shares at `slot`: the index's move, and its best and worst sectors. */
function shares(
  { day, equities, dated, change }: Desk,
  index: SimInstrument,
  slot: number,
  when: string,
) {
  const move = change(index, slot);
  const sectors = [...new Set(equities.map((e) => e.sector))].map((s) => {
    const ms = equities.filter((e) => e.sector === s);
    return { s, move: ms.reduce((t, e) => t + change(e, slot), 0) / ms.length };
  });
  sectors.sort((a, b) => b.move - a.move);
  const best = sectors[0]!;
  const worst = sectors[sectors.length - 1]!;
  const higher = equities.filter((e) => change(e, slot) > 0).length;
  const title =
    Math.abs(move) < 0.15
      ? `${when}: ${index.name} little changed as ${SECTOR_WORDS[best.s]} offset ${SECTOR_WORDS[worst.s]}`
      : move > 0
        ? `${when}: ${index.name} up ${pct(move)} as ${SECTOR_WORDS[best.s]} lead`
        : `${when}: ${index.name} down ${pct(move)} as ${SECTOR_WORDS[worst.s]} weigh`;
  return dated(
    dayStart(day) + slot * SLOT_MS,
    title,
    `${higher} of the 40 shares are higher. ${cap(SECTOR_WORDS[best.s]!)} are ${best.move >= 0 ? "up" : "down"} ${pct(best.move)}, ${SECTOR_WORDS[worst.s]} ${worst.move >= 0 ? "up" : "down"} ${pct(worst.move)}.`,
    [index.symbol],
  );
}

/** Bonds at `slot`: the ten-year's yield and move, and the two-year beside it. */
function rates({ model, day, bySymbol, dated }: Desk, slot: number, when: string) {
  const tenYear = bySymbol.get(BENCHMARKS.tenYear);
  const twoYear = bySymbol.get(BENCHMARKS.twoYear);
  if (!tenYear || !twoYear) return undefined;
  const y10 = model.pathOf(tenYear, day).at[slot]!;
  const y2 = model.pathOf(twoYear, day).at[slot]!;
  const moved = (y10 - model.closeOf(tenYear, day - 1)) * 100;
  const title =
    Math.abs(moved) < 1.5
      ? `${when}: bonds steady, ten-year yield at ${y10.toFixed(2)}%`
      : moved > 0
        ? `${when}: ten-year yield ${bp(moved)} higher at ${y10.toFixed(2)}%`
        : `${when}: bonds rally, ten-year yield ${bp(moved)} lower at ${y10.toFixed(2)}%`;
  const curve = (y10 - y2) * 100;
  return dated(
    dayStart(day) + slot * SLOT_MS,
    title,
    `The two-year is at ${y2.toFixed(2)}%, ${bp(curve)} ${curve >= 0 ? "below" : "above"} the ten-year.`,
    [tenYear.symbol, twoYear.symbol],
  );
}

/** The dollar at `slot`: its move against each pair, on average, and the pair that moved most. */
function dollar({ day, instruments, dated, change }: Desk, slot: number) {
  const pairs = instruments.filter((i) => i.assetClass === "fx");
  if (!pairs.length) return undefined;
  // The dollar's move against each: up when a pair priced in dollars falls.
  const moves = pairs.map((p) => ({
    p,
    move: change(p, slot),
    usd: dollarSide(p) * change(p, slot),
  }));
  const usd = moves.reduce((t, m) => t + m.usd, 0) / moves.length;
  const most = [...moves].sort((a, b) => Math.abs(b.move) - Math.abs(a.move))[0]!;
  const title =
    Math.abs(usd) < 0.08
      ? "Dollar little changed against major currencies"
      : usd > 0
        ? "Dollar firmer against major currencies"
        : "Dollar eases against major currencies";
  return dated(
    dayStart(day) + slot * SLOT_MS,
    title,
    `${most.p.name} moved most, ${most.move >= 0 ? "up" : "down"} ${pct(most.move)}.`,
    [most.p.symbol],
  );
}

/** The index's close, just before midnight: for today, and for yesterday's news a reload still shows. */
function closingReport({ model, day, bySymbol, dated }: Desk): Dated[] {
  const index = bySymbol.get(BENCHMARKS.index);
  if (!index) return [];
  const move = (model.closeOf(index, day) / model.closeOf(index, day - 1) - 1) * 100;
  return [
    dated(
      at(day, 23, 55),
      `${index.name} ends the day ${move >= 0 ? "up" : "down"} ${pct(move)}`,
      `It closed at ${model.closeOf(index, day).toFixed(2)}.`,
      [index.symbol],
    ),
  ];
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** A copy of `items` in an order fixed by `r`. */
function shuffle<T>(items: readonly T[], r: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function preview(kind: EventKind, when: string): [string, string] {
  return [`Traders look to ${when} ${RELEASES[kind].name}`, RELEASES[kind].watch];
}

function result(
  e: MarketEvent,
  model: Model,
  bySymbol: Map<string, SimInstrument>,
): [string, string] {
  const s = e.surprise;
  const { impact, reports } = RELEASES[e.kind];
  const reported = bySymbol.get(reports.symbol);
  const moved = reported && isBond(reported) ? model.eventMove(reported, e) * 100 : s * impact.bp;
  const yields = `The ${reports.name} yield ${moved >= 0 ? "rose" : "fell"} ${bp(moved)} in minutes`;
  const dollar =
    impact.usd && Math.abs(s) > 0.3 ? `, and the dollar ${s > 0 ? "firmed" : "eased"}.` : ".";
  return [titleOf(e), `${yields}${dollar}`];
}

/** A result's headline: hotter than forecast, cooler, or in line, by how far its surprise is from none. */
function titleOf({ kind, surprise: s }: MarketEvent): string {
  const { result: words } = RELEASES[kind];
  const threshold = words.threshold ?? 0.3;
  return s > threshold ? words.hot : s < -threshold ? words.cool : words.flat;
}
