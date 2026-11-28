/**
 * The segment's own waveform, a little either side of it, with the playhead when it is inside. Click to play from a
 * point.
 *
 * One clean glass, no fill, its top line the segment's in and out times. The segment's range is a pair of brackets,
 * [ and ], with a fine baseline between them. State lives in the bars: the context outside the segment dim, the
 * segment's own bars bright, the played part orange. Looping over the segment lights the brackets orange.
 */
import { useRef, useState, type PointerEvent } from "react";
import { useFrame } from "../../audio/react";
import { useServices } from "../../services";
import { envelopeOf, trackById } from "../../sessions/derive";
import { clockTenths } from "../../sessions/format";
import type { SegmentData, SessionData } from "../../sessions/types";
import { prepare, screenPalette, useSize } from "../../ui/lib/canvas";
import { drawBars, drawPlayhead } from "../../ui/lib/waveform";

/** The context shown either side of the segment, in seconds. */
const MARGIN = 0.4;

export function MiniWave({
  seg,
  session,
  paused,
  inTransport,
  looping,
}: {
  seg: SegmentData;
  session: SessionData;
  paused: boolean;
  inTransport: boolean;
  looping: boolean;
}) {
  const { engine } = useServices();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, height } = useSize(box);
  const [hover, setHover] = useState<number | null>(null);
  const track = trackById(session, seg.track);
  const from = Math.max(0, seg.start - MARGIN);
  const to = Math.min(session.duration, seg.end + MARGIN);
  const timeAt = (x: number) => from + (x / Math.max(1, width)) * (to - from);
  const xAt = (e: PointerEvent<HTMLDivElement>) =>
    e.clientX - e.currentTarget.getBoundingClientRect().left;

  useFrame(
    paused,
    (pos) => {
      const g = prepare(canvas.current, width, height);
      if (!g || !track) return;
      const c = screenPalette();
      const x = (t: number) => ((t - from) / (to - from)) * width;
      const x0 = Math.round(x(seg.start));
      const x1 = Math.round(x(seg.end));
      const playhead = inTransport && pos >= from && pos <= to ? pos : -1;
      drawBars(g, {
        envelope: envelopeOf(track),
        box: { x: 0, y: 12, w: width, h: height - 24 },
        from,
        to,
        idle: c.music,
        marked: c.bright,
        played: c.played,
        playedUntil: playhead,
        mark: { from: seg.start, to: seg.end },
        bar: 3,
        gap: 2,
      });
      drawBrackets(g, { x0, x1, height, line: c.line, ink: looping ? c.played : c.dim });
      if (playhead >= 0) {
        // The timeline's playhead, a size smaller, down to where the brackets' feet stand.
        drawPlayhead(g, Math.round(x(pos)), {
          top: 0,
          bottom: height - 2,
          half: 5,
          colour: c.played,
        });
      }
      if (hover !== null) {
        g.fillStyle = c.dim;
        g.fillRect(Math.round(hover), 0, 1, height);
      }
    },
    [width, height, seg, hover, inTransport, looping],
  );

  // The glass is a display: the segment's in and out on its top line, as the transport's display prints its time.
  return (
    <div
      className="clip-wave screen"
      role="img"
      aria-label={`Waveform of the segment, ${clockTenths(seg.start)} to ${clockTenths(seg.end)}, ${(seg.end - seg.start).toFixed(1)} seconds. Click to play from a point.`}
    >
      <span className="clip-wave-range" aria-hidden>
        {clockTenths(seg.start)} – {clockTenths(seg.end)}
      </span>
      <div
        ref={box}
        className="clip-wave-plot"
        onPointerDown={(e) => engine.cue(session.id, timeAt(xAt(e)), engine.get().playing)}
        onPointerMove={(e) => setHover(xAt(e))}
        onPointerLeave={() => setHover(null)}
      >
        <canvas ref={canvas} />
      </div>
    </div>
  );
}

/**
 * The baseline between the in and out, then the two as a pair of brackets, [ and ]: an upright with a serif at its
 * head and its foot, each pointing in. Looping over the segment, they are lit orange (`ink`).
 */
function drawBrackets(
  g: CanvasRenderingContext2D,
  {
    x0,
    x1,
    height,
    line,
    ink,
  }: { x0: number; x1: number; height: number; line: string; ink: string },
) {
  g.fillStyle = line;
  g.fillRect(x0, Math.round(height / 2), x1 - x0, 1);
  g.fillStyle = ink;
  const head = 2,
    foot = height - 4;
  for (const [at, serif] of [
    [x0, x0],
    [x1, x1 - 6],
  ] as const) {
    g.fillRect(at, head, 1, foot - head + 2);
    g.fillRect(serif, head, 7, 2);
    g.fillRect(serif, foot, 7, 2);
  }
}
