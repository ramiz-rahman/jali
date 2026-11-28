/**
 * The channel tuner's model: where a band's channels sit across the drawing, which blocks the tuner can rest on, and
 * which networks a block collides with and how much each one costs it. Pure functions of the scan, so what the tuner
 * shows is decided here and tested beside it. The costs are the same ones scans/channels.ts scores with, split out
 * per network so the readout can say who is to blame.
 */
import {
  blocks,
  channelList,
  isAllowed,
  isDfs,
  isPsc,
  overlapMHz,
  signalWeight,
  spanOf,
  type BandReport,
  type Block,
  type Span,
} from "#src/scans/channels.ts";
import type { Band, WifiNetwork } from "#src/scans/types.ts";

/** Stretches of a band with Wi-Fi channels in them, in MHz. 5 GHz has holes the drawing closes up with a break. */
const RANGES: Record<Band, [number, number][]> = {
  "2.4": [[2400, 2484]],
  // UNII-1/2A (36 to 64), UNII-2C (100 to 144), UNII-3 (149 to 165).
  "5": [
    [5170, 5330],
    [5490, 5730],
    [5735, 5835],
  ],
  "6": [[5945, 7125]],
};

export interface AxisSegment {
  lowMHz: number;
  highMHz: number;
  x0: number;
  x1: number;
}

export interface BandAxis {
  segments: AxisSegment[];
  /** Pixels for a frequency, clamped into the nearest segment. */
  x: (mhz: number) => number;
  /** The x of each break between segments, where the drawing jumps a hole in the band. */
  breaks: number[];
}

/**
 * A band laid across [left, right] px: its channel ranges at one scale, with `gap` px between ranges instead of the
 * MHz nobody may use. Keeps the drawing about the channels, not about the holes.
 */
export function bandAxis(band: Band, left: number, right: number, gap = 18): BandAxis {
  const ranges = RANGES[band];
  const mhz = ranges.reduce((s, [lo, hi]) => s + hi - lo, 0);
  const scale = Math.max(0, right - left - gap * (ranges.length - 1)) / mhz;
  let at = left;
  const segments = ranges.map(([lo, hi]) => {
    const seg = { lowMHz: lo, highMHz: hi, x0: at, x1: at + (hi - lo) * scale };
    at = seg.x1 + gap;
    return seg;
  });
  const x = (f: number): number => {
    // The last segment starting at or below f (or the first), with f clamped into it: a frequency in a hole sits
    // at the end of the range below it.
    // tsc needs the cast (an index may be past the end); the rule reads the type without it.
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion
    const s = segments.filter((g) => g.lowMHz <= f).pop() ?? (segments[0] as AxisSegment);
    return s.x0 + (Math.min(s.highMHz, Math.max(s.lowMHz, f)) - s.lowMHz) * scale;
  };
  const breaks = segments.slice(1).map((s) => s.x0 - gap / 2);
  return { segments, x, breaks };
}

/** Where the tuner can rest at a width: every valid block, low to high. */
export const tunerStops = (band: Band, widthMHz: number): Block[] =>
  blocks(band, band === "2.4" ? 20 : widthMHz);

const mid = (s: Span) => (s.lowMHz + s.highMHz) / 2;

/** A block's centre frequency, MHz. */
export const centreOf = (b: Block) => mid(b.span);

/** Where the tuner opens: on your block, or on the best one when you are on another band. */
export function openingStop(report: BandReport, stops: Block[]): number {
  const mine = report.networks.find((n) => n.current);
  const at = mine ? stopOf(stops, mine) : undefined;
  return (
    (at !== undefined ? stops[at]?.primary : report.recommendation?.best.block.primary) ??
    stops[0]?.primary ??
    0
  );
}

/** The best block at `widthMHz`; 2.4 GHz is ranked at one width only. */
export function bestAt(report: BandReport, widthMHz: number): Block | undefined {
  const rec = report.recommendation;
  return (
    rec?.byWidth.find((c) => c.block.widthMHz === widthMHz)?.block ??
    (report.band === "2.4" ? rec?.best.block : undefined)
  );
}

/** The band's noise floor: your radio's own reading when you are on it, else the middle of what the scan reported. */
export function noiseFloor(report: BandReport): number | undefined {
  const mine = report.networks.find((n) => n.current);
  const noises = report.networks
    .flatMap((n) => (n.noiseDbm !== undefined ? [n.noiseDbm] : []))
    .sort((a, b) => a - b);
  return mine?.noiseDbm ?? noises[Math.floor(noises.length / 2)];
}

/** The stop nearest a frequency: the one holding it, or the closest centre. */
export function stopNear(stops: Block[], mhz: number): number {
  let best = 0;
  let dist = Infinity;
  stops.forEach((b, i) => {
    const d = mhz >= b.span.lowMHz && mhz < b.span.highMHz ? -1 : Math.abs(mid(b.span) - mhz);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** The stop a network sits in at this width: the block holding its primary channel. */
export function stopOf(stops: Block[], net: WifiNetwork): number | undefined {
  if (net.channel === undefined) return undefined;
  if (net.band === "2.4") {
    const i = stops.findIndex((b) => b.primary === net.channel);
    return i < 0 ? undefined : i;
  }
  const i = stops.findIndex(
    (b) => net.channel !== undefined && net.channel >= b.primary && net.channel <= b.last,
  );
  return i < 0 ? undefined : i;
}

export interface Hit {
  net: WifiNetwork;
  overlapMHz: number;
  /** Of the narrower of the two, how much they share: 1 is full. */
  frac: number;
  /** Overlapping without lining up, which costs more: the two cannot decode each other to take turns. */
  partial: boolean;
  /** What this network adds to the block's load (scoreBlock's sum is the sum of these). */
  cost: number;
}

/** The networks in `others` a block collides with, costliest first. */
export function hitsIn(block: Block, others: WifiNetwork[]): Hit[] {
  const out: Hit[] = [];
  for (const net of others) {
    const span = spanOf(net);
    if (!span || net.band !== block.band) continue;
    const overlap = overlapMHz(block.span, span);
    if (overlap <= 0) continue;
    const narrower = Math.min(block.span.widthMHz, span.widthMHz);
    const frac = Math.min(1, overlap / narrower);
    const partial = overlap < narrower;
    out.push({
      net,
      overlapMHz: overlap,
      frac,
      partial,
      cost: signalWeight(net.signalDbm) * frac * (partial ? 1.25 : 1),
    });
  }
  return out.sort((a, b) => b.cost - a.cost);
}

/** A block's name as people say it: "channel 6", "channels 116–128". */
export const blockName = (b: Block): string =>
  b.primary === b.last ? `channel ${b.primary}` : `channels ${b.primary}–${b.last}`;

/** The same, short, for the drawing and the readout's headline: "CH 6", "CH 116–128". */
export const blockTag = (b: Block): string =>
  b.primary === b.last ? `CH ${b.primary}` : `CH ${b.primary}–${b.last}`;

/** The DFS stretch of 5 GHz as MHz, for the drawing's hatch. */
export const DFS_SPANS: Span[] = [
  { lowMHz: 5250, highMHz: 5330, widthMHz: 80 },
  { lowMHz: 5490, highMHz: 5730, widthMHz: 240 },
];

/** Only 1, 6 and 11 sit clear of each other on 2.4 GHz. */
export const CLEAN_24 = [1, 6, 11];

/** Where a band's allowed list applies: the channels, and the country the scan named. */
export interface AllowedList {
  channels: number[];
  country?: string;
}

/**
 * One line on what is particular about a block, the reason a person might not pick it even when it is quiet, or
 * none: not allowed where you are, DFS, a 2.4 GHz channel off 1/6/11, a 6 GHz preferred scanning channel.
 */
export function blockCaveat(
  b: Block,
  allowed?: AllowedList,
): { tone: "flag" | "ok"; text: string } | undefined {
  if (allowed && !isAllowed(b, allowed.channels)) {
    const where = allowed.country ? `in ${allowed.country}` : "where you are";
    return {
      tone: "flag",
      text: `Not allowed ${where}: your computer lists only channels ${channelList(b.band, allowed.channels)} on this band, so a router there will not offer this block.`,
    };
  }
  if (b.band === "2.4" && !CLEAN_24.includes(b.primary)) {
    const near = CLEAN_24.filter((c) => Math.abs(c - b.primary) < 5);
    return {
      tone: "flag",
      text: `Channel ${b.primary} straddles ${near.map((c) => `channel ${c}`).join(" and ")}: it collides with networks on both. Stick to 1, 6 or 11.`,
    };
  }
  if (b.band === "5" && b.dfs) {
    const all = Array.from({ length: b.widthMHz / 20 }, (_, i) => b.primary + 4 * i);
    const some = all.some((c) => !isDfs(c));
    return {
      tone: "flag",
      text: `${some ? "Part of this block is" : "This block is"} DFS, shared with radar: the router listens for a minute before using it and leaves if it hears any. Some older devices cannot join.`,
    };
  }
  if (b.band === "6" && isPsc(b.primary))
    return {
      tone: "ok",
      text: "A preferred scanning channel: clients probe these first, so they find the network fast.",
    };
  return undefined;
}
