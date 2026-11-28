/**
 * The capture's timeline, over the packet list: a trace in two lanes around a centre line, like a conversation's
 * waveform. What the capture's first sender sends rises above the line; what comes back falls below it. A bar's
 * height is the packet's length on the wire, its colour its protocol's layer; a TCP analysis flag is a yellow diamond
 * on the line. Packets the display filter hides stay as grey ghosts, so the filter's cut is visible; a rail under the
 * trace shows which stretch the list has in view; the selected packet is the accent's playhead. Point to read a packet,
 * click or drag to scrub the selection through the capture.
 *
 * It is a slider over the packets the list shows: the arrow keys, Page Up and Down, Home and End move the selection,
 * and its value says which packet, when and how long. The x axis is capture time, or packet order when bursts crowd
 * together (a capture with long pauses packs its packets into a few pixels by time).
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useJaliTheme } from "jali-layout/react";
import { topLayer } from "#src/packets/fields.ts";
import type { Layer, Packet } from "#src/packets/types.ts";
import { FLAG_MEANS } from "#src/packets/tcp-analysis.ts";
import { useWidth } from "#src/ui/lib/use-width.ts";
import { runKey } from "#src/ui/lib/keys.ts";
import { cssColor, fitCanvas } from "./canvas";

type Axis = "time" | "order";

/** Room at either end, so the first and last bars and the playhead's cap aren't cut by the edge. */
const PAD = 12;
/** Room between a lane's tallest bar and the track's edge. */
const HEADROOM = 4;
/** A flag's diamond: its half-width. */
const FLAG_R = 4.5;

const LAYER_VARS: Record<Layer, string> = {
  link: "--nr-layer-link",
  net: "--nr-layer-net",
  transport: "--nr-layer-transport",
  app: "--nr-layer-app",
  crypt: "--nr-layer-crypt",
};

const seconds = (s: number) =>
  s === 0
    ? "0"
    : s >= 1
      ? `${+s.toFixed(2)} s`
      : s >= 0.001
        ? `${+(s * 1000).toFixed(1)} ms`
        : `${+(s * 1e6).toFixed(0)} µs`;

/** The unit a span of time reads best in, and its size in seconds. */
const unitFor = (span: number): [string, number] =>
  span >= 1 ? ["s", 1] : span >= 0.001 ? ["ms", 1e-3] : ["µs", 1e-6];

/** Round tick steps, about `count` across `span`: 1, 2 or 5 times a power of ten. */
function ticks(span: number, count: number): number[] {
  if (span <= 0) return [0];
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= span + step * 1e-6; v += step) out.push(v);
  return out;
}

/** A packet's x on the strip: by its time into the capture, or by its number. */
const xAt = (p: Packet, by: Axis, t0: number, span: number, inner: number, count: number) =>
  by === "time"
    ? PAD + ((p.rel - t0) / span) * inner
    : PAD + ((p.n - 0.5) / Math.max(1, count)) * inner;

/** A lane's key in the legend: a bar rising from, or falling below, a line. */
function LaneKey({ up }: { up: boolean }) {
  return (
    <svg className="pk-tl-key-mark" viewBox="0 0 12 12" width="12" height="12" aria-hidden>
      <rect x="0" y={up ? 9 : 2} width="12" height="1" className="pk-tl-key-line" />
      <rect x="4" y={up ? 1 : 3} width="4" height="8" className="pk-tl-key-bar" />
    </svg>
  );
}

export function PacketTimeline({
  packets,
  rows,
  current,
  view,
  onPick,
  label,
}: {
  /** Every packet of the capture, in capture order. */
  packets: readonly Packet[];
  /** The packets the list shows (after the display filter): what the slider moves through. */
  rows: readonly Packet[];
  current?: number;
  /** The first and last packet numbers in the list's view, marked on the rail under the trace. */
  view?: [number, number];
  onPick: (n: number) => void;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = useWidth(canvas);
  const [axis, setAxis] = useState<Axis>("time");
  const [hover, setHover] = useState<number>();
  const theme = useJaliTheme();
  const dragging = useRef(false);

  const t0 = packets[0]?.rel ?? 0;
  const span = Math.max(0, (packets.at(-1)?.rel ?? 0) - t0);
  // Without a span of time (one packet, or every one at the same instant), time can't spread them: use order.
  const by: Axis = span > 0 ? axis : "order";
  const maxLen = useMemo(() => packets.reduce((m, p) => Math.max(m, p.wireLength), 1), [packets]);
  const shownSet = useMemo(() => new Set(rows.map((p) => p.n)), [rows]);
  // Each packet's layer, worked out once per capture: the strip redraws as the list scrolls.
  const layers = useMemo(() => packets.map(topLayer), [packets]);
  // The two lanes: the capture's first sender above the line, everyone answering it below. A capture between two
  // hosts names the other; one with more names them as a crowd.
  const me = packets[0]?.src ?? "";
  const others = useMemo(() => {
    const set = new Set<string>();
    for (const p of packets) if (p.src !== me) set.add(p.src);
    return set;
  }, [packets, me]);
  const othersName =
    others.size === 1 ? [...others][0] : others.size ? `${others.size} other hosts` : undefined;
  const flagged = useMemo(() => rows.some((p) => p.analysis.length > 0), [rows]);
  const inner = Math.max(1, width - PAD * 2);
  const xOf = (p: Packet) => xAt(p, by, t0, span, inner, packets.length);

  // Draw: the centre line, the ghosts the filter hides, the bars in their lanes, and the flags on the line.
  useEffect(() => {
    const el = canvas.current;
    if (!el || width === 0) return;
    const inner = Math.max(1, width - PAD * 2);
    const xOf = (p: Packet) => xAt(p, by, t0, span, inner, packets.length);
    const fit = fitCanvas(el);
    if (!fit) return;
    const { ctx, w, h } = fit;
    ctx.clearRect(0, 0, w, h);
    const mid = Math.round(h / 2);
    const laneH = mid - HEADROOM;
    const gap = inner / Math.max(1, packets.length);
    const bw = Math.max(1, Math.min(6, Math.floor(gap * 0.55)));
    const color = (name: string) => cssColor(el, name);
    const colours = Object.fromEntries(
      Object.entries(LAYER_VARS).map(([layer, v]) => [layer, color(v)]),
    ) as Record<Layer, string>;
    const ghost = color("--cy-ink-mute");
    const flag = color("--cy-flag");
    const line = color("--cy-line-deco");
    const well = color("--pk-tl-well");

    ctx.fillStyle = line;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(PAD, mid, inner, 1);

    // Ghosts first, so a shown packet at the same x draws over them.
    ctx.fillStyle = ghost;
    ctx.globalAlpha = 0.3;
    packets.forEach((p) => {
      if (shownSet.has(p.n)) return;
      const x = Math.round(xOf(p));
      const bh = Math.max(2, Math.round(Math.sqrt(p.wireLength / maxLen) * laneH));
      ctx.fillRect(x, p.src === me ? mid - bh : mid + 1, 1, bh);
    });

    ctx.globalAlpha = 1;
    packets.forEach((p, i) => {
      if (!shownSet.has(p.n)) return;
      const x = Math.round(xOf(p) - bw / 2);
      const bh = Math.max(3, Math.round(Math.sqrt(p.wireLength / maxLen) * laneH));
      // A flagged stub no taller than its diamond would only poke out round it: the diamond stands for it.
      if (p.analysis.length && bh <= FLAG_R + 3) return;
      ctx.fillStyle = colours[layers[i] ?? "link"];
      ctx.fillRect(x, p.src === me ? mid - bh : mid + 1, bw, bh);
    });

    // Flags on the line, outlined in the well's colour so they stand apart from a yellow TCP bar behind them.
    ctx.fillStyle = flag;
    ctx.strokeStyle = well;
    ctx.lineWidth = 2;
    packets.forEach((p) => {
      if (!p.analysis.length || !shownSet.has(p.n)) return;
      const x = Math.round(xOf(p)) + 0.5;
      const y = mid + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y - FLAG_R);
      ctx.lineTo(x + FLAG_R, y);
      ctx.lineTo(x, y + FLAG_R);
      ctx.lineTo(x - FLAG_R, y);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    });
  }, [width, packets, layers, shownSet, by, maxLen, me, t0, span, theme]);

  const nearest = (clientX: number): Packet | undefined => {
    const el = canvas.current;
    if (!el || !rows.length) return undefined;
    const x = clientX - el.getBoundingClientRect().left;
    let best: Packet | undefined;
    let d = Infinity;
    for (const p of rows) {
      const dx = Math.abs(xOf(p) - x);
      if (dx < d) {
        d = dx;
        best = p;
      }
    }
    return best;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = nearest(e.clientX);
    if (p) onPick(p.n);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = nearest(e.clientX);
    setHover(p?.n);
    if (dragging.current && p && p.n !== current) onPick(p.n);
  };
  const endDrag = () => {
    dragging.current = false;
  };

  const at = rows.findIndex((p) => p.n === current);
  const pickAt = (i: number) => {
    const p = rows[Math.max(0, Math.min(rows.length - 1, i))];
    if (p) onPick(p.n);
  };
  const page = Math.max(1, Math.round(rows.length / 10));
  const onKeyDown = (e: KeyboardEvent) =>
    rows.length > 0 &&
    runKey(e, {
      ArrowRight: () => pickAt(at + 1),
      ArrowUp: () => pickAt(at + 1),
      ArrowLeft: () => pickAt(at - 1),
      ArrowDown: () => pickAt(at - 1),
      PageUp: () => pickAt(at + page),
      PageDown: () => pickAt(at - page),
      Home: () => pickAt(0),
      End: () => pickAt(rows.length - 1),
    });

  const cur = current === undefined ? undefined : packets[current - 1];
  const hovered = hover === undefined ? undefined : packets[hover - 1];
  const describe = (p: Packet) =>
    `Packet ${p.n}, ${seconds(p.rel - t0)} in, from ${p.src}, ${p.protocol}, ${p.wireLength} bytes${p.analysis.length ? `, ${p.analysis.map((a) => a.label).join(", ")}` : ""}`;

  // The axis: round numbers, the unit written once, on the last.
  const [unit, unitSize] = unitFor(span);
  const tickMarks =
    by === "time"
      ? ticks(span, Math.max(2, Math.floor(width / 96))).map((v, i, all) => ({
          x: PAD + (v / span) * inner,
          text: `${+(v / unitSize).toFixed(3)}${i === all.length - 1 ? ` ${unit}` : ""}`,
        }))
      : ticks(packets.length, Math.max(2, Math.floor(width / 80)))
          .map((v) => Math.max(1, v))
          .filter((v, i, all) => all.indexOf(v) === i)
          .map((v) => ({
            x: PAD + ((v - 0.5) / Math.max(1, packets.length)) * inner,
            text: `#${v}`,
          }));
  const pct = (x: number) => `${(x / Math.max(1, width)) * 100}%`;

  // The list's view, as a stretch of the rail: hidden while the list shows every row, when it would say nothing.
  const [v0, v1] = view ?? [0, 0];
  const a = v0 > 0 ? packets[v0 - 1] : undefined;
  const b = v1 > 0 ? packets[v1 - 1] : undefined;
  const wholeList = rows[0]?.n === v0 && rows.at(-1)?.n === v1;
  const rail =
    a && b && width && !wholeList
      ? { left: xOf(a) - 3, width: Math.max(6, xOf(b) - xOf(a) + 6) }
      : undefined;

  return (
    <div className="pk-tl">
      <div className="pk-tl-head">
        <span data-kit="label">Timeline</span>
        <span className="pk-tl-legend" aria-hidden>
          <span className="pk-tl-key">
            <LaneKey up />
            {me}
          </span>
          {othersName ? (
            <span className="pk-tl-key">
              <LaneKey up={false} />
              {othersName}
            </span>
          ) : null}
          {flagged ? (
            <span className="pk-tl-key" data-key="flag" title={FLAG_MEANS}>
              <i />
              Flagged
            </span>
          ) : null}
        </span>
        <span className="pk-tl-axis-switch" role="group" aria-label="Spread the packets by">
          {(["time", "order"] as const).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={by === a}
              disabled={a === "time" && span === 0}
              onClick={() => setAxis(a)}
            >
              {a === "time" ? "Time" : "Order"}
            </button>
          ))}
        </span>
      </div>
      <div
        className="pk-tl-track"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={1}
        aria-valuemax={Math.max(1, rows.length)}
        aria-valuenow={at >= 0 ? at + 1 : 1}
        aria-valuetext={cur ? describe(cur) : "No packet selected"}
        title="Click or drag to scrub through the capture; the arrow keys step packet by packet"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => setHover(undefined)}
      >
        <canvas ref={canvas} className="pk-tl-canvas" aria-hidden />
        {hovered && width && hovered.n !== current ? (
          <span
            className="pk-tl-hover"
            aria-hidden
            style={{ transform: `translateX(${xOf(hovered)}px)` }}
          />
        ) : null}
        {cur && width ? (
          <span
            className="pk-tl-marker"
            aria-hidden
            style={{ transform: `translateX(${xOf(cur)}px)` }}
          />
        ) : null}
      </div>
      <div className="pk-tl-axis" aria-hidden>
        {rail ? (
          <i className="pk-tl-rail" style={{ left: pct(rail.left), width: pct(rail.width) }} />
        ) : null}
        {tickMarks.map((t, i) => (
          <span
            key={t.text}
            data-end={i === tickMarks.length - 1 && i > 0 ? "" : undefined}
            style={{ left: pct(t.x) }}
          >
            {t.text}
          </span>
        ))}
      </div>
      {hovered && width ? (
        <p
          className="pk-tl-tip"
          aria-hidden
          data-layer={topLayer(hovered)}
          style={{ left: `clamp(0px, calc(${pct(xOf(hovered))} - 130px), calc(100% - 260px))` }}
        >
          <span className="pk-tl-tip-head">
            <b>#{hovered.n}</b>
            <span className="pk-tl-tip-proto">{hovered.protocol}</span>
            <span>{hovered.wireLength} B</span>
            <span>{seconds(hovered.rel - t0)}</span>
          </span>
          <span className="pk-tl-tip-route">
            {hovered.src} → {hovered.dst}
          </span>
          {hovered.analysis.length ? (
            <span className="pk-tl-tip-flag">
              {hovered.analysis.map((x) => x.label).join(", ")}
            </span>
          ) : (
            <span className="pk-tl-tip-info">{hovered.info}</span>
          )}
        </p>
      ) : null}
    </div>
  );
}
