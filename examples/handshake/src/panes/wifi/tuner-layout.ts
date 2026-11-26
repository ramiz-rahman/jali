/**
 * Where everything in the channel tuner's drawing goes, for a band, its networks, the block the window rests on and
 * the drawing's width in pixels: the axes, the tags over your block and the best one, the channel numbers and the
 * load strip under the axis, each network's bell, which names fit, and what the pointer is over. Pure, so the
 * drawing (tuner-svg.tsx) only draws what this decides.
 */
import {
  blocks,
  congestionLevel,
  isAllowed,
  nameOf,
  scoreBlock,
  spanOf,
  type Block,
  type Candidate,
} from "#src/scans/channels.ts";
import type { Band, WifiNetwork } from "#src/scans/types.ts";
import { placeLabels } from "./geometry";
import {
  bandAxis,
  blockCaveat,
  blockName,
  centreOf,
  CLEAN_24,
  hitsIn,
  type AllowedList,
} from "./tuner-model";

const DBM_TOP = -30;
const DBM_BOTTOM = -100;
/** Where a network with no reported signal is drawn. */
const UNKNOWN_DBM = -75;
/** Mono at the micro size is about this wide a character. */
export const CHAR = 6.6;
/** A network's name tag: its height, and the room round its text. */
export const TAG_H = 15;
const TAG_PAD = 12;

export interface TunerNetwork {
  net: WifiNetwork;
  /** Index in the pane's list, for the table beside it. */
  index: number;
}

/** How a network is drawn: yours, one the window collides with, or a neighbour. */
export type NetKind = "me" | "hit" | "net";

/** A network on the drawing: its bell from `x0` to `x1`, its top at its signal. */
export interface Placed {
  m: TunerNetwork;
  x0: number;
  x1: number;
  top: number;
}

/** A tag over the spectrum, on your block or the best one; `row` 1 when it would sit on the other. */
export interface SpanTag {
  kind: "you" | "best";
  x0: number;
  x1: number;
  text: string;
  row: number;
}

export interface TunerInput {
  band: Band;
  nets: TunerNetwork[];
  /** Where the window can rest, low to high, at the width chosen. */
  stops: Block[];
  /** The stop the window is on. */
  at: number;
  /** Your block, and its score, when you are on this band. */
  mine?: Candidate;
  /** The best block at this width. */
  best?: Block;
  /** The channels you may use on this band, when the scan said. */
  allowed?: AllowedList;
  /** The drawing's width, px. */
  width: number;
}

export type TunerLayout = ReturnType<typeof tunerLayout>;

const dbmOf = (m: TunerNetwork) => m.net.signalDbm ?? UNKNOWN_DBM;

export function tunerLayout({ band, nets, stops, at, mine, best, allowed, width }: TunerInput) {
  const block = stops[at] ?? stops[0];
  const others = nets.filter((m) => !m.net.current).map((m) => m.net);
  const hits = block ? hitsIn(block, others) : [];
  const hitSet = new Set(hits.map((h) => h.net));
  const kindOf = (net: WifiNetwork): NetKind =>
    net.current ? "me" : hitSet.has(net) ? "hit" : "net";
  const score = block ? scoreBlock(block, others) : undefined;
  const isMine = !!(
    block &&
    mine &&
    mine.block.primary === block.primary &&
    mine.block.widthMHz === block.widthMHz
  );
  const isBest = !!(block && best && best.primary === block.primary);
  const offLimits = !!(block && allowed && !isAllowed(block, allowed.channels));

  const narrow = width < 520;
  const dfsRow = band === "5";
  const right = Math.max(46 + 40, width - 16);
  const axis = bandAxis(band, 46, right, narrow ? 14 : 22);
  const x = axis.x;
  const span = (b: Block) => [x(b.span.lowMHz), x(b.span.highMHz)] as const;

  // Tags along the top: your block and the best one. One that would sit on the other moves up a row.
  const tags: SpanTag[] = [];
  if (mine && mine.block.band === band) {
    const [a, b] = span(mine.block);
    tags.push({
      kind: "you",
      x0: a,
      x1: b,
      text:
        best?.primary === mine.block.primary && best.widthMHz === mine.block.widthMHz
          ? "YOU · BEST"
          : "YOU",
      row: 0,
    });
  }
  if (
    best &&
    !(mine && best.primary === mine.block.primary && mine.block.widthMHz === best.widthMHz)
  ) {
    const [a, b] = span(best);
    const clash = tags.some((t) => a < t.x1 + 44 && b > t.x0 - 44);
    tags.push({ kind: "best", x0: a, x1: b, text: "BEST", row: clash ? 1 : 0 });
  }

  const pad = {
    left: 46,
    right: 16,
    top: tags.some((t) => t.row > 0) ? 66 : 48,
    bottom: dfsRow ? 66 : 44,
  };
  const height = (narrow ? 236 : 292) + (pad.top - 48) + (pad.bottom - 44);
  const base = height - pad.bottom;
  const y = (dbm: number) =>
    base -
    ((Math.min(DBM_TOP, Math.max(DBM_BOTTOM, dbm)) - DBM_BOTTOM) / (DBM_TOP - DBM_BOTTOM)) *
      (base - pad.top);

  // Channels for the axis and the load strip: every 20 MHz channel, thinned for labels at 22 px apart.
  const channels = blocks(band, 20);
  let lastLabel = -100;
  const ticks = channels.map((b) => {
    const atX = x(centreOf(b));
    const clean = band === "2.4" && CLEAN_24.includes(b.primary);
    const label =
      clean || atX - lastLabel >= Math.max(narrow ? 26 : 22, String(b.primary).length * CHAR + 10);
    if (label) lastLabel = atX;
    const off = !!allowed && !allowed.channels.includes(b.primary);
    return { ch: b.primary, at: atX, label, clean, off };
  });
  const spacing = band === "2.4" ? 5 : 20;
  const busy = channels.map((b) => ({
    ch: b.primary,
    x0: x(centreOf(b) - spacing / 2) + 1,
    x1: x(centreOf(b) + spacing / 2) - 1,
    level: congestionLevel(scoreBlock(b, others).congestion),
  }));

  // Hairlines where the blocks meet (1, 6 and 11 on 2.4 GHz), so the band reads as blocks to click or drag across.
  const slotDividers: number[] = [];
  if (band === "2.4") {
    for (const ch of CLEAN_24) {
      const b = channels.find((c) => c.primary === ch);
      if (b) slotDividers.push(x(centreOf(b)));
    }
  } else {
    const seen = new Set<number>();
    for (const s of stops) {
      for (const edge of [s.span.lowMHz, s.span.highMHz]) {
        const px = Math.round(x(edge));
        if (!seen.has(px)) {
          seen.add(px);
          slotDividers.push(x(edge));
        }
      }
    }
  }

  const placed: Placed[] = nets.flatMap((m) => {
    const s = spanOf(m.net);
    return s ? [{ m, x0: x(s.lowMHz), x1: x(s.highMHz), top: y(dbmOf(m)) }] : [];
  });

  // Painter's order: the loudest bells at the back, so stacked bells on one channel never wash each other out and
  // every tier can be pointed at.
  const priority = (m: TunerNetwork) => (m.net.current ? 2 : hitSet.has(m.net) ? 1 : 0);
  const stackOrder = [...placed].sort(
    (a, b) => dbmOf(b.m) - dbmOf(a.m) || priority(a.m) - priority(b.m),
  );

  // Names: yours first, then collisions, then neighbours, loudest first in each; one that would overlap is left out.
  const labelOrder = [...placed].sort(
    (a, b) => priority(b.m) - priority(a.m) || dbmOf(b.m) - dbmOf(a.m),
  );
  const labelOf = (p: Placed) => {
    const name = nameOf(p.m.net);
    const text = name.length > 18 ? `${name.slice(0, 17)}…` : name;
    const w = Math.round(text.length * CHAR + TAG_PAD);
    const half = w / 2;
    const cx = Math.max(pad.left + half + 2, Math.min(right - half - 2, (p.x0 + p.x1) / 2));
    return { text, w, cx, y: Math.max(pad.top + TAG_H + 1, p.top - 4) };
  };
  const fits = placeLabels(
    labelOrder.map((p) => {
      const l = labelOf(p);
      return { x: l.cx, y: l.y, w: l.w, h: TAG_H };
    }),
    pad.left,
    right,
    3,
  );
  const labels = labelOrder.filter((_, i) => fits[i]).map((p) => ({ p, ...labelOf(p) }));

  const [wx0, wx1] = block ? span(block) : [0, 0];
  const window = { x0: wx0, width: Math.max(2, wx1 - wx0), top: pad.top - 4, bottom: base };

  return {
    block,
    hits,
    kindOf,
    score,
    isMine,
    isBest,
    caveat: block ? blockCaveat(block, allowed) : undefined,
    /** The window rests on a block you may not use where you are. */
    offLimits,
    narrow,
    dfsRow,
    right,
    axis,
    x,
    span,
    y,
    pad,
    height,
    base,
    tags,
    ticks,
    busy,
    slotDividers,
    placed,
    stackOrder,
    labels,
    window,
    /** The stop whose centre is nearest `px`: where dragging puts the window. */
    stopAt(px: number) {
      let nearest = 0;
      let d = Infinity;
      stops.forEach((b, i) => {
        const dd = Math.abs(x(centreOf(b)) - px);
        if (dd < d) {
          d = dd;
          nearest = i;
        }
      });
      return nearest;
    },
    /** The network whose bell is under (px, py), frontmost first; null for none. */
    bellAt(px: number, py: number) {
      for (let i = stackOrder.length - 1; i >= 0; i--) {
        const p = stackOrder[i];
        if (p && px >= p.x0 && px <= p.x1 && py >= p.top && py <= base) return p.m.index;
      }
      return null;
    },
    /** The block in words, for the slider's value. */
    valueText: block
      ? `${blockName(block)}, ${block.widthMHz} MHz${block.dfs ? ", DFS" : ""}: ${score?.congestion ?? 0}% congestion, ${hits.length} network${hits.length === 1 ? "" : "s"} overlapping${isMine ? ", your block" : ""}${isBest ? ", the best at this width" : ""}${offLimits ? ", not allowed where you are" : ""}`
      : "No blocks",
  };
}
