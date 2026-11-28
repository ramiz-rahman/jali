/**
 * Where the ladder's rows go. A row is one packet, at the moment it passed the capture point; the space above it is
 * the time since the one before, so a round trip reads as distance. Every arrow takes the same time to cross (half
 * a round trip, as the capture point can't see the far end), so with the scale set by the measured round trip, a
 * question's arrow meets its answer's at the far side: the handshake draws its V. Packets close together keep a
 * row's height apart; a pause too long to draw is cut short and labelled.
 */
import type { Arrow, Chapter } from "#src/packets/ladder.ts";

/** A row's height, and so the closest two packets can be. */
export const ROW = 30;

/**
 * An arrow's drop across the wire: half a round trip when one was measured. A host's own traffic has no one round
 * trip (each answer takes its own time), so its arrows run nearly level and an answer's distance below its question
 * is the time it took; the slight drop only says which way each one goes.
 */
const DROP_RTT = 40;
const DROP_HOST = 8;
/** px per second of capture time, when there is no round trip to set it. */
const HOST_SCALE = 1400;
/** The most space a pause takes before it is cut, and the space a cut pause takes. */
const MAX_RTT = 3 * DROP_RTT;
const MAX_HOST = 96;
const CUT = 64;
/** A gap gets its time printed in it once there is room for a line of text. */
const LABELLED = 26;

export interface RowPlan {
  /** Space above the row, beyond its own height. */
  space: number;
  /** The time the space stands for, printed in it; a cut pause says so. */
  gap?: { text: string; cut: boolean };
  /** The row starts a chapter: its header stands in for the space. */
  starts: boolean;
}

export interface Plan {
  /** An arrow's drop from where it leaves to where it lands, in px. */
  drop: number;
  rows: RowPlan[];
}

/** Milliseconds, to a tenth, as the ladder prints every time. */
export const msText = (s: number) => (s * 1000).toFixed(1);
export const ms = (s: number) => `${msText(s)} ms`;
/** A span: in milliseconds, or seconds once it is one or more. */
export const span = (s: number) => (s >= 1 ? `${s.toFixed(2)} s` : ms(s));

export function planRows(arrows: Arrow[], chapters: Chapter[], rtt: number | undefined): Plan {
  const drop = rtt ? DROP_RTT : DROP_HOST;
  const scale = rtt ? (2 * DROP_RTT) / rtt : HOST_SCALE;
  const max = rtt ? MAX_RTT : MAX_HOST;
  const starts = new Set(chapters.map((c) => c.from));
  const rows = arrows.map((a, i): RowPlan => {
    const prev = arrows[i - 1];
    if (!prev) return { space: 0, starts: true };
    if (starts.has(i)) return { space: 0, starts: true };
    const dt = a.t - prev.t;
    const want = dt * scale;
    if (want > max)
      return { space: CUT, gap: { text: `${span(dt)} later`, cut: true }, starts: false };
    const space = Math.max(0, want - ROW);
    return {
      space,
      gap: space >= LABELLED ? { text: `+${ms(dt)}`, cut: false } : undefined,
      starts: false,
    };
  });
  return { drop, rows };
}

/** Which chapter an arrow is in. */
export const chapterAt = (chapters: Chapter[], i: number) =>
  chapters.findIndex((c) => i >= c.from && i <= c.to);
