/**
 * The channel tuner's drawing, layer by layer from the back: the scale, the window's fill, the stop the pointer would
 * move it to, the networks' bells, the marks on the dBm axis, the names, the tags over your block and the best one,
 * the channel axis with its load strip, and the window's reticle. Each layer draws what tuner-layout.ts decided.
 */
import type { CSSProperties } from "react";
import type { Block } from "#src/scans/channels.ts";
import { minus } from "#src/format.ts";
import { bellPath, bellShoulder, bracketPath } from "./geometry";
import type { Placed, TunerLayout } from "./tuner-layout";
import { CHAR, TAG_H } from "./tuner-layout";
import { blockTag, DFS_SPANS } from "./tuner-model";

type G = { g: TunerLayout };

const MAJOR_DBM = [-40, -60, -80];
const MINOR_DBM = [-50, -70, -90];

/** The gradients and textures the layers fill with, under ids of this tuner's own (`gid`). */
export function Defs({ gid }: { gid: string }) {
  return (
    <defs>
      <linearGradient id={`${gid}-net`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="tuner-stop-net" stopOpacity="0.22" />
        <stop offset="1" className="tuner-stop-net" stopOpacity="0.03" />
      </linearGradient>
      <linearGradient id={`${gid}-hit`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="tuner-stop-hit" stopOpacity="0.34" />
        <stop offset="1" className="tuner-stop-hit" stopOpacity="0.07" />
      </linearGradient>
      <linearGradient id={`${gid}-me`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="tuner-stop-me" stopOpacity="0.32" />
        <stop offset="1" className="tuner-stop-me" stopOpacity="0.05" />
      </linearGradient>
      <linearGradient id={`${gid}-noise`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="tuner-stop-noise" stopOpacity="0.16" />
        <stop offset="1" className="tuner-stop-noise" stopOpacity="0.03" />
      </linearGradient>
      <linearGradient id={`${gid}-win`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="tuner-stop-lvl" stopOpacity="0.16" />
        <stop offset="1" className="tuner-stop-lvl" stopOpacity="0.03" />
      </linearGradient>
      <pattern
        id={`${gid}-hit-hatch`}
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <line x1="0" y1="0" x2="0" y2="6" className="tuner-hit-hatch" />
      </pattern>
      <pattern id={`${gid}-me-scan`} width="4" height="4" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="4" y2="0" className="tuner-me-scan" />
      </pattern>
      <pattern
        id={`${gid}-hatch`}
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <line x1="0" y1="0" x2="0" y2="6" className="tuner-hatch" />
      </pattern>
    </defs>
  );
}

/**
 * The scale behind everything: each stretch of the band a recessed well (the gaps are frequency breaks), hairlines
 * where blocks meet, the dBm axis and its gridlines, the breaks marked on 5 GHz, and the noise floor.
 */
export function Scale({ g, gid, noiseDbm }: G & { gid: string; noiseDbm?: number }) {
  const { axis, pad, y, base } = g;
  const top = g.window.top;
  return (
    <>
      {axis.segments.map((s) => (
        <rect
          key={s.lowMHz}
          className="tuner-well"
          x={s.x0}
          y={top}
          width={Math.max(0, s.x1 - s.x0)}
          height={base - top}
        />
      ))}
      {g.slotDividers.map((sx) => (
        <line key={sx} className="tuner-slot-line" x1={sx} x2={sx} y1={top} y2={base} />
      ))}
      <line className="tuner-y-rail" x1={pad.left} x2={pad.left} y1={top} y2={base} />
      {MINOR_DBM.map((d) => (
        <line
          key={d}
          className="tuner-minor-tick"
          x1={pad.left - 3}
          x2={pad.left}
          y1={y(d)}
          y2={y(d)}
        />
      ))}
      {MAJOR_DBM.map((d) => (
        <g key={d}>
          <line className="tuner-major-tick" x1={pad.left - 5} x2={pad.left} y1={y(d)} y2={y(d)} />
          {axis.segments.map((s) => (
            <line key={s.lowMHz} className="tuner-grid" x1={s.x0} x2={s.x1} y1={y(d)} y2={y(d)} />
          ))}
          <text className="tuner-tick" x={pad.left - 8} y={y(d) + 3.5} textAnchor="end">
            {minus(d)}
          </text>
        </g>
      ))}
      <text className="tuner-tick tuner-unit" x={pad.left - 8} y={top + 4} textAnchor="end">
        dBm
      </text>
      {axis.breaks.map((bx) => (
        <g key={bx} className="tuner-break-mark">
          <line x1={bx} x2={bx} y1={top + 6} y2={base - 6} className="tuner-break-seam" />
          <path
            className="tuner-break-slash"
            d={`M${bx - 4},${base + 4} L${bx - 1},${base - 4} M${bx + 1},${base + 4} L${bx + 4},${base - 4}`}
          />
        </g>
      ))}
      {noiseDbm !== undefined ? (
        <g className="tuner-noise">
          {axis.segments.map((s) => (
            <g key={s.lowMHz}>
              <rect
                x={s.x0}
                y={y(noiseDbm)}
                width={Math.max(0, s.x1 - s.x0)}
                height={Math.max(0, base - y(noiseDbm))}
                fill={`url(#${gid}-noise)`}
              />
              <line x1={s.x0} x2={s.x1} y1={y(noiseDbm)} y2={y(noiseDbm)} />
            </g>
          ))}
        </g>
      ) : null}
    </>
  );
}

/** The window's fill and its two rails, behind the bells. */
export function WindowFill({ g, gid }: G & { gid: string }) {
  const { x0, width, top, bottom } = g.window;
  return (
    <g className="tuner-window-fill" style={{ transform: `translateX(${x0}px)` } as CSSProperties}>
      <rect x={0} y={top} width={width} height={bottom - top} fill={`url(#${gid}-win)`} />
      <line x1={0} x2={0} y1={top} y2={bottom} className="tuner-window-rail" />
      <line x1={width} x2={width} y1={top} y2={bottom} className="tuner-window-rail" />
    </g>
  );
}

/** Where the window would go: the stop the pointer is nearest, outlined, with its name when there is room. */
export function Ghost({ g, block }: G & { block: Block }) {
  const [x0, x1] = g.span(block);
  const { top, bottom } = g.window;
  const tag = blockTag(block);
  const tagW = tag.length * CHAR + 10;
  return (
    <g className="tuner-ghost-group">
      <rect
        className="tuner-ghost"
        x={x0}
        y={top}
        width={Math.max(2, x1 - x0)}
        height={bottom - top}
      />
      <path className="tuner-ghost-brackets" d={bracketPath(x0, top, x1, bottom, 8)} />
      {x1 - x0 >= 46 ? (
        <g className="tuner-ghost-pill">
          <rect x={(x0 + x1) / 2 - tagW / 2} y={top + 5} width={tagW} height={15} />
          <text x={(x0 + x1) / 2} y={top + 16} textAnchor="middle">
            {tag}
          </text>
        </g>
      ) : null}
    </g>
  );
}

/** Each network as a bell over its MHz, as tall as it is loud; the one pointed at is drawn last, in front. */
export function Bells({
  g,
  gid,
  active,
  spot,
}: G & { gid: string; active: number | null; spot?: number }) {
  const order =
    active === null
      ? g.stackOrder
      : [
          ...g.stackOrder.filter((p) => p.m.index !== active),
          ...g.stackOrder.filter((p) => p.m.index === active),
        ];
  return (
    <g className="tuner-bells">
      {order.map((p, i) => {
        const kind = g.kindOf(p.m.net);
        const d = bellPath(p.x0, p.x1, p.top, g.base);
        const sh = bellShoulder(p.x0, p.x1);
        return (
          <g
            key={p.m.index}
            className="tuner-carrier"
            data-kind={kind}
            data-hover={p.m.index === active ? "" : undefined}
            data-spot={p.m.index === spot ? "" : undefined}
            style={{ "--i": i } as CSSProperties}
          >
            <path
              className="tuner-bell"
              data-kind={kind}
              data-unknown={p.m.net.signalDbm === undefined ? "" : undefined}
              d={d}
              fill={`url(#${gid}-${kind})`}
            />
            {kind === "hit" ? (
              <path className="tuner-bell-tex" d={d} fill={`url(#${gid}-hit-hatch)`} />
            ) : kind === "me" ? (
              <path className="tuner-bell-tex" d={d} fill={`url(#${gid}-me-scan)`} />
            ) : null}
            <line
              className="tuner-cap"
              data-kind={kind}
              x1={p.x0 + sh}
              x2={p.x1 - sh}
              y1={p.top}
              y2={p.top}
            />
          </g>
        );
      })}
    </g>
  );
}

/** The noise floor's figure on the dBm axis, where it doesn't crowd a gridline's. */
export function NoiseMark({ g, noiseDbm }: G & { noiseDbm: number }) {
  const { y, pad } = g;
  if (!MAJOR_DBM.every((d) => Math.abs(y(noiseDbm) - y(d)) >= 14)) return null;
  return (
    <g className="tuner-noise-axis">
      <line x1={pad.left - 5} x2={pad.left} y1={y(noiseDbm)} y2={y(noiseDbm)} />
      <rect x={4} y={y(noiseDbm) - 7.5} width={35} height={15} />
      <text x={35} y={y(noiseDbm) + 3.5} textAnchor="end">
        {minus(noiseDbm)}
      </text>
    </g>
  );
}

/** A line from the dBm axis to the top of the network pointed at, with its figure. */
export function Crosshair({ g, at }: G & { at: Placed }) {
  const left = g.pad.left;
  const dbm = at.m.net.signalDbm;
  return (
    <g className="tuner-crosshair" data-kind={g.kindOf(at.m.net)}>
      <line x1={left} x2={at.x0} y1={at.top} y2={at.top} />
      <circle cx={left} cy={at.top} r={2.5} />
      {dbm !== undefined ? (
        <g className="tuner-crosshair-badge">
          <rect x={4} y={at.top - 8} width={37} height={16} />
          <text x={37} y={at.top + 3.5} textAnchor="end">
            {minus(dbm)}
          </text>
        </g>
      ) : null}
    </g>
  );
}

/** The networks' names, on a backing so they read over the bells: the ones that fit. */
export function Labels({ g, active }: G & { active: number | null }) {
  return g.labels.map(({ p, text, w, cx, y }) => (
    <g
      key={p.m.index}
      className="tuner-label"
      data-kind={g.kindOf(p.m.net)}
      data-hover={p.m.index === active ? "" : undefined}
    >
      <rect className="tuner-label-bg" x={cx - w / 2} y={y - TAG_H} width={w} height={TAG_H} />
      <rect className="tuner-label-bar" x={cx - w / 2} y={y - TAG_H} width={2.5} height={TAG_H} />
      <text className="tuner-name" x={cx + 1.5} y={y - 3.5} textAnchor="middle">
        {text}
      </text>
    </g>
  ));
}

/** YOU and BEST, each a bracket over its block's span. */
export function SpanTags({ g }: G) {
  return g.tags.map((t) => {
    const ty = g.pad.top - 22 - t.row * 18;
    const cx = Math.max(g.pad.left + 26, Math.min(g.right - 26, (t.x0 + t.x1) / 2));
    const pillW = Math.max(38, Math.round(t.text.length * 7.2 + 14));
    return (
      <g key={t.kind} className="tuner-tag" data-kind={t.kind}>
        <path d={`M${t.x0 + 1},${ty + 6} V${ty} H${t.x1 - 1} V${ty + 6}`} />
        <rect className="tuner-tag-bg" x={cx - pillW / 2} y={ty - 7.5} width={pillW} height={15} />
        <text x={cx} y={ty + 4} textAnchor="middle">
          {t.text}
        </text>
      </g>
    );
  });
}

/**
 * Under the spectrum: the axis, how busy each 20 MHz channel is, a rail under the window's channels, the channel
 * numbers (1, 6 and 11 marked on 2.4 GHz), and on 5 GHz the DFS stretches.
 */
export function ChannelAxis({ g, gid, block }: G & { gid: string; block: Block }) {
  const { base, pad, x } = g;
  const inBlock = (ch: number) => ch >= block.primary && ch <= block.last;
  return (
    <>
      {g.axis.segments.map((s) => (
        <line key={s.lowMHz} className="tuner-axis" x1={s.x0} x2={s.x1} y1={base} y2={base} />
      ))}
      {g.busy.map((b) => (
        <rect
          key={b.ch}
          className="tuner-busy"
          data-level={b.level}
          data-on={inBlock(b.ch) ? "" : undefined}
          x={b.x0}
          y={base + 5}
          width={Math.max(1, b.x1 - b.x0)}
          height={6}
        />
      ))}
      <line
        className="tuner-active-rail"
        x1={0}
        x2={g.window.width}
        y1={base + 13.5}
        y2={base + 13.5}
        style={{ transform: `translateX(${g.window.x0}px)` } as CSSProperties}
      />
      {g.ticks.map((t) =>
        t.label ? (
          <g key={t.ch}>
            {t.clean ? (
              <rect
                className="tuner-clean-dot"
                data-on={inBlock(t.ch) ? "" : undefined}
                x={t.at - 1.75}
                y={base + 35}
                width={3.5}
                height={3.5}
                transform={`rotate(45 ${t.at} ${base + 36.75})`}
              />
            ) : null}
            <text
              className="tuner-tick"
              data-clean={t.clean ? "" : undefined}
              data-on={inBlock(t.ch) ? "" : undefined}
              data-off={t.off ? "" : undefined}
              x={t.at}
              y={base + 29}
              textAnchor="middle"
            >
              {t.ch}
            </text>
          </g>
        ) : null,
      )}
      <text className="tuner-tick tuner-unit" x={pad.left - 8} y={base + 29} textAnchor="end">
        ch
      </text>
      <text className="tuner-tick tuner-unit" x={pad.left - 8} y={base + 11} textAnchor="end">
        load
      </text>
      {g.dfsRow
        ? DFS_SPANS.map((s) => {
            const a = x(s.lowMHz);
            const b = x(s.highMHz);
            return (
              <g key={s.lowMHz} className="tuner-dfs">
                <rect
                  x={a + 1}
                  y={base + 40}
                  width={Math.max(0, b - a - 2)}
                  height={6}
                  fill={`url(#${gid}-hatch)`}
                />
                <line
                  x1={a + 1}
                  x2={a + 1}
                  y1={base + 38}
                  y2={base + 48}
                  className="tuner-dfs-cap"
                />
                <line
                  x1={b - 1}
                  x2={b - 1}
                  y1={base + 38}
                  y2={base + 48}
                  className="tuner-dfs-cap"
                />
                {b - a > 74 ? (
                  <text x={(a + b) / 2} y={base + 59} textAnchor="middle">
                    DFS · radar
                  </text>
                ) : b - a > 30 ? (
                  <text x={(a + b) / 2} y={base + 59} textAnchor="middle">
                    DFS
                  </text>
                ) : null}
              </g>
            );
          })
        : null}
    </>
  );
}

/** The window's reticle: its top edge with a caret to drag by, its corners, and a sweep as it lands on a block. */
export function Reticle({ g, block }: G & { block: Block }) {
  const { x0, width, top, bottom } = g.window;
  return (
    <g className="tuner-window" style={{ transform: `translateX(${x0}px)` } as CSSProperties}>
      <line className="tuner-window-top" x1={0} x2={width} y1={top} y2={top} />
      <polygon
        className="tuner-window-caret"
        points={`${width / 2 - 4},${top} ${width / 2 + 4},${top} ${width / 2},${top + 4.5}`}
      />
      <path d={bracketPath(0, top, width, bottom, 11)} />
      <rect
        key={`${block.primary}-${block.widthMHz}`}
        className="tuner-sweep"
        x={0}
        y={top}
        width={2}
        height={bottom - top}
        style={{ "--w": `${Math.max(2, width - 2)}px` } as CSSProperties}
      />
    </g>
  );
}
