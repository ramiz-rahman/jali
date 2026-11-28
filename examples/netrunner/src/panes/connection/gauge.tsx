/**
 * A throughput gauge: a 240° dial on a log scale from 0.1 to 10,000 Mbps, its lit segments and needle at the latest
 * half-second's rate while the direction runs, then at its result (in CyberSpec's Readout under it). Log, because a
 * phone on 3 Mbps and fibre at 900 Mbps both deserve a readable needle. Drawn in real pixels at the box's width, so its
 * tick labels stay at the type floor.
 */
import { useRef } from "react";
import { Readout } from "#src/vendor/cyberspec/components/ui/readout.tsx";
import type { Direction } from "#src/live/http.ts";
import { RUN, type Throughput } from "#src/live/connection-model.ts";
import { useFxMoves } from "#src/ui/lib/motion.ts";
import { useWidth } from "#src/ui/lib/use-width.ts";

const LOW = 0.1;
const HIGH = 10_000;
const START = 150; // degrees, clockwise from three o'clock
const SWEEP = 240;
const SEGMENTS = 40;
const DECADES = [0.1, 1, 10, 100, 1000, 10_000];

/** Where a rate sits on the dial, 0 to 1. */
export const dialAt = (mbps: number) =>
  Math.min(1, Math.max(0, Math.log10(mbps / LOW) / Math.log10(HIGH / LOW)));

const polar = (cx: number, cy: number, r: number, turn: number) => {
  const a = ((START + SWEEP * turn) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
};

const decadeLabel = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(v));
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const MB = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

/** One line under the readout: what the direction is doing, or how it ended. */
export function gaugeNote(t: Throughput | undefined, live: boolean): string {
  if (!t) return live ? "Starting…" : "No transfer yet";
  const used = `${seconds(t.ms)} · ${MB(t.bytes)}`;
  if (live) return `Measuring · ${used}`;
  switch (t.stop) {
    case "settled":
      return `Steady after ${used}`;
    case "bytes":
      return `Reached the ${MB(RUN.maxBytes)} limit · ${used}`;
    case "time":
      return `Still varying after ${RUN.maxMs / 1000} s · ${MB(t.bytes)}`;
    default:
      return `Stopped early · ${used}`;
  }
}

export function Gauge({
  direction,
  transfer,
  live,
}: {
  direction: Direction;
  transfer: Throughput | undefined;
  /** This direction is being measured now. */
  live: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);
  const moves = useFxMoves();
  const value = live ? transfer?.windows.at(-1) : transfer?.rate;
  const size = Math.max(150, Math.min(width, 260));
  const cx = size / 2;
  const r = size * 0.4;
  const cy = r + 22;
  const height = cy + r * 0.5 + 6;
  const at = value === undefined ? 0 : dialAt(value);
  const lit = Math.round(at * SEGMENTS);
  const title = direction === "download" ? "Download" : "Upload";
  return (
    <div className="live-gauge" data-direction={direction} data-live={live || undefined} ref={ref}>
      {width ? (
        <svg
          className="live-gauge-dial"
          width={size}
          height={height}
          viewBox={`0 0 ${size} ${height}`}
          aria-hidden
          focusable="false"
        >
          {Array.from({ length: SEGMENTS }, (_, i) => {
            const t = (i + 0.5) / SEGMENTS;
            const [x1, y1] = polar(cx, cy, r - 9, t);
            const [x2, y2] = polar(cx, cy, r, t);
            return (
              <line
                key={i}
                className="live-gauge-seg"
                data-lit={i < lit || undefined}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
              />
            );
          })}
          {DECADES.map((v) => {
            const t = dialAt(v);
            const [x1, y1] = polar(cx, cy, r + 3, t);
            const [x2, y2] = polar(cx, cy, r + 7, t);
            const [lx, ly] = polar(cx, cy, r + 15, t);
            return (
              <g key={v}>
                <line className="live-gauge-tick" x1={x1} y1={y1} x2={x2} y2={y2} />
                <text
                  className="live-gauge-label"
                  x={lx}
                  y={ly}
                  textAnchor={t < 0.3 ? "end" : t > 0.7 ? "start" : "middle"}
                  dominantBaseline="middle"
                >
                  {decadeLabel(v)}
                </text>
              </g>
            );
          })}
          <g
            className="live-gauge-needle"
            data-moves={moves || undefined}
            style={{
              transform: `rotate(${START + SWEEP * at}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
            }}
          >
            <line x1={cx} y1={cy} x2={cx + r - 14} y2={cy} />
          </g>
          <circle className="live-gauge-hub" cx={cx} cy={cy} r={4.5} />
        </svg>
      ) : null}
      {value === undefined ? (
        <p className="live-gauge-name">{title}</p>
      ) : (
        <Readout label={title} value={value} precision={2} unit="Mbps" />
      )}
      <p className="live-note">{gaugeNote(transfer, live)}</p>
    </div>
  );
}
