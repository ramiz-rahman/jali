/**
 * The ladder's wire: the two lifelines, and one arrow per packet between them, its near end on its row in the log.
 * Every arrow drops the same distance as it crosses, half a round trip, so a question and its answer meet at the far
 * side. The handshake's round trips are measured on the capture point's lifeline in the signal colour.
 *
 * Replaying, the wire is drawn only down to the replay's line: an arrow crossing it is a packet in flight, marked
 * where it has got to (LadderFlight, a layer of its own, so a frame redraws only that). Otherwise the packet in view
 * is lit, and a pulse runs along it once when it is chosen. Decoration for a pointer: the log beside it is the
 * keyboard's and the screen reader's.
 */
import { memo } from "react";
import type { Arrow, Chapter, Phase } from "#src/packets/ladder.ts";
import type { Layer } from "#src/packets/types.ts";
import { ROW } from "./layout";

/** The lifelines' distance from the wire's edges. */
const INSET = 12;

/** An arrowhead at (x2, y2), pointing along the line from (x1, y1). */
function head(x1: number, y1: number, x2: number, y2: number) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p = (d: number, s: number) =>
    `${x2 - 8 * Math.cos(a + s * d)},${y2 - 8 * Math.sin(a + s * d)}`;
  return `${x2},${y2} ${p(0.45, 1)} ${p(0.45, -1)}`;
}

export interface WireProps {
  arrows: Arrow[];
  chapters: Chapter[];
  phases: Phase[];
  /** Each row's centre, and each chapter header's top, in the log; the log's height. */
  ys: number[];
  tops: number[];
  width: number;
  height: number;
  drop: number;
  /** Rows a long pause before them was cut short at. */
  cuts: number[];
  current: number;
  hover?: number;
  chapter: number;
  /** Replaying: the clip, LadderFlight's, that draws the arrows only as far as the replay's line. */
  clipId?: string;
  moves: boolean;
  layerOf: (n: number) => Layer;
  onPick: (n: number) => void;
  onHover: (n: number | undefined) => void;
}

/** Where an arrow leaves and lands: from its row across to the far side a drop below, or from there to its row. */
const endsOf = (a: Arrow, y: number, width: number, drop: number) =>
  a.out
    ? ([INSET, y, width - INSET, y + drop] as const)
    : ([width - INSET, y - drop, INSET, y] as const);

export const LadderWire = memo(function LadderWire({
  arrows,
  chapters,
  phases,
  ys,
  tops,
  width,
  height,
  drop,
  cuts,
  current,
  hover,
  chapter,
  clipId,
  moves,
  layerOf,
  onPick,
  onHover,
}: WireProps) {
  if (!width || ys.length !== arrows.length) return null;
  const xC = INSET;
  const xS = width - INSET;
  const ends = (a: Arrow, y: number) => endsOf(a, y, width, drop);
  const yOfN = (n: number) => ys[arrows.findIndex((a) => a.n === n)] ?? 0;
  const inChapter = (i: number) =>
    chapter < 0 || (i >= (chapters[chapter]?.from ?? 0) && i <= (chapters[chapter]?.to ?? 0));
  const replaying = clipId !== undefined;
  const cur = arrows[current];

  return (
    <svg
      className="pk-ladder-svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      onPointerLeave={() => onHover(undefined)}
    >
      <g className="pk-ladder-deco">
        {/* The chapter in view, as a wash down the wire; every chapter starts at a hairline. */}
        {chapter >= 0 ? (
          <rect
            x={0}
            y={tops[chapter] ?? 0}
            width={width}
            height={(tops[chapter + 1] ?? height) - (tops[chapter] ?? 0)}
            className="pk-ladder-wash"
          />
        ) : null}
        {[xC, xS].map((x) => (
          <line key={x} x1={x} x2={x} y1={0} y2={height} className="pk-ladder-life" />
        ))}
        {/* A pause cut short: the lifelines broken across it. */}
        {cuts.map((i) => {
          const y = (ys[i] ?? 0) - ROW / 2 - 32;
          return (
            <g key={i} className="pk-ladder-cut">
              {[xC, xS].map((x) => (
                <g key={x}>
                  <rect x={x - 6} y={y - 6} width={12} height={12} className="pk-ladder-cut-gap" />
                  <path d={`M${x - 6},${y - 2}l12,-5M${x - 6},${y + 5}l12,-5`} />
                </g>
              ))}
            </g>
          );
        })}
        {/* Each handshake's round trip, on the capture point's clock: from its question leaving to its answer. */}
        {phases.map((ph) => {
          const y1 = yOfN(ph.from);
          const y2 = yOfN(ph.to);
          return (
            <path
              key={ph.label}
              d={`M${xC + 3},${y1}h5M${xC + 3},${y1}V${y2}M${xC + 3},${y2}h5`}
              className="pk-ladder-rtt"
            />
          );
        })}
      </g>

      <g clipPath={clipId ? `url(#${clipId})` : undefined}>
        {arrows.map((a, i) => {
          const y = ys[i] ?? 0;
          const [x1, y1, x2, y2] = ends(a, y);
          return (
            <g
              key={a.n}
              className="pk-ladder-arrow"
              data-layer={layerOf(a.n)}
              data-flag={a.flagged ? "" : undefined}
              data-crypt={a.encrypted ? "" : undefined}
              data-current={i === current ? "" : undefined}
              data-hover={a.n === hover ? "" : undefined}
              data-aside={inChapter(i) ? undefined : ""}
              onClick={() => onPick(a.n)}
              onPointerEnter={() => onHover(a.n)}
            >
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="pk-ladder-hit" />
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="pk-ladder-line" />
              <polygon points={head(x1, y1, x2, y2)} className="pk-ladder-head" />
              {/* Where it passed the capture point: on its row. */}
              <rect x={xC - 3} y={y - 3} width={6} height={6} className="pk-ladder-tap" />
            </g>
          );
        })}
      </g>

      {/* The packet in view: a pulse runs along it once, from sender to receiver, each time one is chosen. */}
      {cur && moves && !replaying ? (
        <line
          key={cur.n}
          {...(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2 }))(ends(cur, ys[current] ?? 0))}
          pathLength={100}
          className="pk-ladder-pulse"
          data-layer={layerOf(cur.n)}
        />
      ) : null}
    </svg>
  );
});

/**
 * A replay's frame: the clip the wire is drawn through, down to the replay's line, and each packet in flight, where
 * it has got to on its way across. Its own SVG over the wire, so a frame redraws only this.
 */
export function LadderFlight({
  arrows,
  ys,
  width,
  height,
  drop,
  playY,
  layerOf,
  clipId,
}: {
  arrows: Arrow[];
  ys: number[];
  width: number;
  height: number;
  drop: number;
  playY: number;
  layerOf: (n: number) => Layer;
  clipId: string;
}) {
  if (!width) return null;
  return (
    <svg className="pk-ladder-svg pk-ladder-flight" width={width} height={height} aria-hidden>
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={-drop} width={width} height={Math.max(0, playY + drop)} />
        </clipPath>
      </defs>
      {arrows.map((a, i) => {
        const [x1, y1, x2, y2] = endsOf(a, ys[i] ?? 0, width, drop);
        if (playY <= Math.min(y1, y2) || playY >= Math.max(y1, y2)) return null;
        const f = (playY - y1) / (y2 - y1);
        return (
          <circle
            key={a.n}
            cx={x1 + (x2 - x1) * f}
            cy={playY}
            r={3.5}
            className="pk-ladder-shard"
            data-layer={layerOf(a.n)}
          />
        );
      })}
    </svg>
  );
}
