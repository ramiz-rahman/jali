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
import { isBond } from "../classes";
import type { Equity, Headline, Instrument } from "../types";
import { DAY_MS, dayStart, SLOT_MS, SLOTS, SLOTS_PER_MINUTE } from "./clock";
import { eventsOn, IMPACT, nextEvent, type EventKind, type MarketEvent } from "./calendar";
import type { SimInstrument } from "./instruments";
import { dollarSide } from "./dynamics";
import type { Model } from "./model";
import { createRandom, seedOf, STREAM } from "./random";

/** A headline before the market numbers it. */
export type HeadlineDraft = Omit<Headline, "id" | "time">;
export interface Dated {
  time: number;
  draft: HeadlineDraft;
}

const SOURCES = ["Meridian Wire", "Desk Notes", "Ledger Daily", "Market Brief"];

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
const ANNOUNCEMENTS: ((
  n: Equity,
  other: Equity,
  r: ReturnType<typeof createRandom>,
) => [string, string])[] = [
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
const at = (day: number, h: number, m = 0) => dayStart(day) + (h * 60 + m) * 60_000;

/** What a day's news needs of the market: its instruments and prices. */
export interface NewsSource {
  model: Model;
  instruments: readonly SimInstrument[];
}

/** `day`'s headlines, oldest first. `wraps`: the day's market reports too, which need its slots (model.pathOf). */
export function newsOf({ model, instruments }: NewsSource, day: number, wraps: boolean): Dated[] {
  const seed = model.seed;
  const r = createRandom(seedOf(seed, STREAM.headlines, day));
  const source = () => r.pick(SOURCES);
  const out: Dated[] = [];
  const add = (time: number, title: string, body: string, symbols: string[]) =>
    out.push({ time, draft: { title, body, source: source(), symbols } });
  const equities = instruments.filter((i): i is Equity => i.assetClass === "equity");
  const bySymbol = new Map<string, SimInstrument>(instruments.map((i) => [i.symbol, i]));
  const price = (inst: SimInstrument, slot: number) =>
    model.priceOf(inst, model.pathOf(inst, day).at[slot]!);
  const prev = (inst: SimInstrument) => model.priceOf(inst, model.closeOf(inst, day - 1));
  const change = (inst: SimInstrument, slot: number) => (price(inst, slot) / prev(inst) - 1) * 100;

  // News days: each one's headline as its price jumps, never the same line twice in a day.
  const moves = equities
    .flatMap((inst) => {
      const n = model.newsDayOf(inst, day);
      return n ? [{ inst, ...n }] : [];
    })
    .sort((a, b) => a.slot - b.slot);
  let ups = r.int(0, UP.length - 1);
  let downs = r.int(0, DOWN.length - 1);
  for (const m of moves) {
    const up = m.size > 0;
    const title = up
      ? UP[ups++ % UP.length]!(m.inst.name)
      : DOWN[downs++ % DOWN.length]!(m.inst.name);
    const size = (Math.exp(Math.abs(m.size)) - 1) * 100;
    add(
      dayStart(day) + (m.slot + 2) * SLOT_MS,
      title,
      `${m.inst.symbol} moved about ${pct(size)} within minutes; volume is running at several times its usual pace.`,
      [m.inst.symbol],
    );
  }

  // Announcements: a handful of companies, none with a news day, each line once.
  const quiet = equities.filter((e) => !moves.some((m) => m.inst === e));
  const order = shuffle([...ANNOUNCEMENTS.keys()], r);
  const count = 4 + r.int(0, 3);
  const picked = shuffle(quiet, r).slice(0, count);
  picked.forEach((company, i) => {
    const other = r.pick(equities.filter((e) => e.sector !== company.sector));
    const [title, body] = ANNOUNCEMENTS[order[i % order.length]!]!(company, other, r);
    const time = at(day, 6) + Math.floor(r.next() * 16 * 60) * 60_000;
    add(
      time,
      title,
      body,
      title.includes(other.name) ? [company.symbol, other.symbol] : [company.symbol],
    );
  });

  // Releases: previews the day before and that morning, then the result.
  for (const kind of ["jobs", "inflation", "decision"] as const) {
    const e = nextEvent(seed, day + 1, kind);
    if (e?.day === day + 1)
      add(at(day, 16), ...preview(kind, `${weekdayOf(e.day)}'s`), symbolsOf(kind));
  }
  for (const e of eventsOn(seed, day)) {
    add(at(day, 7), ...preview(e.kind, "today's"), symbolsOf(e.kind));
    add(dayStart(day) + (e.slot + 2) * SLOT_MS, ...result(e, model, bySymbol), symbolsOf(e.kind));
  }

  // The market as it stands, from its prices then (today), or the day's close (an earlier day).
  const index = bySymbol.get("MX40");
  const tenYear = bySymbol.get("GOV10Y");
  const twoYear = bySymbol.get("GOV2Y");
  if (index && wraps) {
    const shares = (slot: number, when: string) => {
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
          ? `${when}: Meridian 40 little changed as ${SECTOR_WORDS[best.s]} offset ${SECTOR_WORDS[worst.s]}`
          : move > 0
            ? `${when}: Meridian 40 up ${pct(move)} as ${SECTOR_WORDS[best.s]} lead`
            : `${when}: Meridian 40 down ${pct(move)} as ${SECTOR_WORDS[worst.s]} weigh`;
      add(
        dayStart(day) + slot * SLOT_MS,
        title,
        `${higher} of the 40 shares are higher. ${cap(SECTOR_WORDS[best.s]!)} are ${best.move >= 0 ? "up" : "down"} ${pct(best.move)}, ${SECTOR_WORDS[worst.s]} ${worst.move >= 0 ? "up" : "down"} ${pct(worst.move)}.`,
        ["MX40"],
      );
    };
    const rates = (slot: number, when: string) => {
      if (!tenYear || !twoYear) return;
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
      add(
        dayStart(day) + slot * SLOT_MS,
        title,
        `The two-year is at ${y2.toFixed(2)}%, ${bp(curve)} ${curve >= 0 ? "below" : "above"} the ten-year.`,
        ["GOV10Y", "GOV2Y"],
      );
    };
    const dollar = (slot: number) => {
      const pairs = instruments.filter((i) => i.assetClass === "fx");
      if (!pairs.length) return;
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
      add(
        dayStart(day) + slot * SLOT_MS,
        title,
        `${most.p.name} moved most, ${most.move >= 0 ? "up" : "down"} ${pct(most.move)}.`,
        [most.p.symbol],
      );
    };
    const slotAt = (h: number, m = 0) => (h * 60 + m) * SLOTS_PER_MINUTE;
    rates(slotAt(8), "Europe opens");
    dollar(slotAt(8, 5));
    shares(slotAt(12, 30), "European trade");
    shares(slotAt(16, 30), "New York trade");
    rates(slotAt(16, 35), "New York trade");
    shares(slotAt(21), "After New York's close");
    if (isFriday(day)) {
      const week =
        (price(index, slotAt(20)) / model.priceOf(index, model.closeOf(index, day - 7)) - 1) * 100;
      add(
        at(day, 20),
        `Meridian 40 set for a weekly ${week >= 0 ? "gain" : "loss"} of ${pct(week)}`,
        "The index is on course for its close against last Friday's.",
        ["MX40"],
      );
    }
  }
  if (index) {
    const move = (model.closeOf(index, day) / model.closeOf(index, day - 1) - 1) * 100;
    add(
      at(day, 23, 55),
      `Meridian 40 ends the day ${move >= 0 ? "up" : "down"} ${pct(move)}`,
      `It closed at ${model.closeOf(index, day).toFixed(2)}.`,
      ["MX40"],
    );
  }

  return out
    .filter((d) => d.time < dayStart(day) + SLOTS * SLOT_MS)
    .sort((a, b) => a.time - b.time);
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** A copy of `items` in an order fixed by `r`. */
function shuffle<T>(items: readonly T[], r: ReturnType<typeof createRandom>): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function symbolsOf(kind: EventKind): string[] {
  return kind === "auction" ? ["GOV10Y"] : ["GOV2Y", "GOV10Y", "EURUSD"];
}

const NAMES: Record<EventKind, string> = {
  jobs: "jobs report",
  inflation: "inflation figures",
  retail: "retail sales figures",
  decision: "central bank's rate decision",
  auction: "ten-year auction",
};
const WATCH: Record<EventKind, string> = {
  jobs: "Economists expect hiring to hold steady; the two-year yield is the one to watch.",
  inflation: "Economists expect the core rate to ease by a tenth.",
  retail: "Spending is expected to have risen modestly.",
  decision: "No change is expected; traders will read the statement for the next move.",
  auction: "Dealers expect solid demand for the sale.",
};

function preview(kind: EventKind, when: string): [string, string] {
  return [`Traders look to ${when} ${NAMES[kind]}`, WATCH[kind]];
}

function result(e: MarketEvent, model: Model, bySymbol: Map<string, Instrument>): [string, string] {
  const s = e.surprise;
  const hot = s > 0.3;
  const cool = s < -0.3;
  const two = bySymbol.get(e.kind === "auction" ? "GOV10Y" : "GOV2Y");
  const moved = two && isBond(two) ? model.eventMove(two, e) * 100 : s * IMPACT[e.kind].bp;
  const which = e.kind === "auction" ? "ten-year" : "two-year";
  const yields = `The ${which} yield ${moved >= 0 ? "rose" : "fell"} ${bp(moved)} in minutes`;
  const dollar =
    IMPACT[e.kind].usd && Math.abs(s) > 0.3
      ? `, and the dollar ${s > 0 ? "firmed" : "eased"}.`
      : ".";
  const body = `${yields}${dollar}`;
  switch (e.kind) {
    case "jobs":
      return [
        hot
          ? "Hiring beats forecasts; yields jump"
          : cool
            ? "Hiring slows more than expected; yields fall"
            : "Hiring in line with forecasts",
        body,
      ];
    case "inflation":
      return [
        hot
          ? "Inflation runs hotter than forecast"
          : cool
            ? "Inflation cools more than expected"
            : "Inflation in line with forecasts",
        body,
      ];
    case "retail":
      return [
        hot
          ? "Retail sales beat forecasts"
          : cool
            ? "Retail sales fall short of forecasts"
            : "Retail sales in line with forecasts",
        body,
      ];
    case "decision":
      return [
        s > 0.6
          ? "Central bank holds rates, but warns it could raise them again"
          : s < -0.6
            ? "Central bank cuts rates by a quarter point"
            : "Central bank holds rates, as expected",
        body,
      ];
    case "auction":
      return [
        hot
          ? "Weak demand at the ten-year auction lifts yields"
          : cool
            ? "Strong demand at the ten-year auction"
            : "Ten-year auction draws average demand",
        body,
      ];
  }
}
