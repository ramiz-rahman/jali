/**
 * The channel tuner: one band's spectrum with a window the width of a channel block laid over it, which a person
 * drags (or steps with the arrow keys) from block to block. Each network is a bell over the MHz it occupies, as tall
 * as it is loud; the ones the window overlaps light up as collisions, and the readout below decodes what that block
 * would give you: how busy it is, against where you are now, and who is to blame. Your block and the best one at
 * this width are tagged along the top; a strip under the axis shows how busy each 20 MHz channel is.
 *
 * The drawing is in pixels (it re-measures its width, and 1 unit is 1 px), so its labels keep the type scale at
 * 360px and at 2000px. Where everything goes is tuner-layout.ts; the layers are tuner-svg.tsx. It is one tab stop, a
 * slider: its value is the block, said in words. Everything the drawing shows is also in the readout's text.
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  bandName,
  CONGESTION_LEVELS,
  congestionLevel,
  levelLabel,
  nameOf,
  signalQuality,
  type Block,
  type Candidate,
} from "#src/scans/channels.ts";
import type { Band } from "#src/scans/types.ts";
import { minus } from "#src/format.ts";
import { runKey } from "#src/ui/lib/keys.ts";
import { useWidth } from "#src/ui/lib/use-width.ts";
import { HudTip, TipRow, useSvgId } from "./hud";
import { tunerLayout, type TunerNetwork } from "./tuner-layout";
import type { AllowedList } from "./tuner-model";
import { TunerReadout } from "./tuner-readout";
import {
  Bells,
  ChannelAxis,
  Crosshair,
  Defs,
  Ghost,
  Labels,
  NoiseMark,
  Reticle,
  Scale,
  SpanTags,
  WindowFill,
} from "./tuner-svg";

export type { TunerNetwork };

export function ChannelTuner({
  band,
  nets,
  stops,
  at,
  onTune,
  mine,
  best,
  allowed,
  noiseDbm,
  spot,
}: {
  band: Band;
  nets: TunerNetwork[];
  /** Where the window can rest, low to high, at the width chosen. */
  stops: Block[];
  /** The stop the window is on. */
  at: number;
  onTune: (stop: number) => void;
  /** Your block, as you are on it now, and its score, when you are on this band. */
  mine?: Candidate;
  /** The best block at this width. */
  best?: Block;
  /** The channels you may use on this band, when the scan said; the rest are dimmed and flagged. */
  allowed?: AllowedList;
  /** The noise floor the scan reported for this band, if it did. */
  noiseDbm?: number;
  /** A network picked in the table, to light up. */
  spot?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const gid = useSvgId("tune");
  // The stop the pointer would move the window to, the bell under it, and a network pointed at in the readout.
  const [ghost, setGhost] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [listHover, setListHover] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const dragging = useRef(false);

  const g = tunerLayout({ band, nets, stops, at, mine, best, allowed, width });
  const { block, score } = g;
  const active = hover ?? listHover;
  const netIndex = new Map(nets.map((m) => [m.net, m.index]));

  const local = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const onDown = (e: PointerEvent<SVGRectElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    const [px] = local(e);
    onTune(g.stopAt(px));
    setGhost(null);
  };
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const [px, py] = local(e);
    const s = g.stopAt(px);
    if (dragging.current) {
      if (s !== at) onTune(s);
      setHover(null);
      return;
    }
    setGhost(s === at ? null : s);
    setHover(g.bellAt(px, py));
  };
  const onUp = () => {
    dragging.current = false;
  };
  const onLeave = () => {
    if (dragging.current) return;
    setGhost(null);
    setHover(null);
  };

  const tuneTo = (stop: number) => onTune(Math.min(stops.length - 1, Math.max(0, stop)));
  const onKey = (e: KeyboardEvent) =>
    runKey(e, {
      ArrowRight: () => tuneTo(at + 1),
      ArrowUp: () => tuneTo(at + 1),
      ArrowLeft: () => tuneTo(at - 1),
      ArrowDown: () => tuneTo(at - 1),
      Home: () => tuneTo(0),
      End: () => tuneTo(stops.length - 1),
      PageUp: () => tuneTo(at + 4),
      PageDown: () => tuneTo(at - 4),
    });

  const tip = g.placed.find((p) => p.m.index === hover);
  const inspected = g.placed.find((p) => p.m.index === active);
  const ghostBlock = ghost !== null ? stops[ghost] : undefined;

  return (
    <div
      className="tuner"
      ref={box}
      data-level={score ? congestionLevel(score.congestion) : "clear"}
    >
      <div
        className="tuner-deck"
        role="slider"
        tabIndex={0}
        aria-label={`Channel tuner, ${band} GHz`}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, stops.length - 1)}
        aria-valuenow={at}
        aria-valuetext={g.valueText}
        aria-keyshortcuts="ArrowLeft ArrowRight Home End PageUp PageDown"
        onKeyDown={onKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        data-focused={focused ? "" : undefined}
        data-dim={active !== null ? "" : undefined}
      >
        <DeckBar band={band} nets={nets} noiseDbm={noiseDbm} />

        <div className="tuner-stage">
          {width > 0 && block ? (
            <svg
              width={width}
              height={g.height}
              viewBox={`0 0 ${width} ${g.height}`}
              aria-hidden
              focusable="false"
              className="tuner-svg"
            >
              <Defs gid={gid} />
              <Scale g={g} gid={gid} noiseDbm={noiseDbm} />
              <WindowFill g={g} gid={gid} />
              {ghostBlock ? <Ghost g={g} block={ghostBlock} /> : null}
              <Bells g={g} gid={gid} active={active} spot={spot} />
              {noiseDbm !== undefined ? <NoiseMark g={g} noiseDbm={noiseDbm} /> : null}
              {inspected ? <Crosshair g={g} at={inspected} /> : null}
              <Labels g={g} active={active} />
              <SpanTags g={g} />
              <ChannelAxis g={g} gid={gid} block={block} />
              <Reticle g={g} block={block} />
              <rect
                className="tuner-hit-area"
                x={g.pad.left}
                y={0}
                width={g.right - g.pad.left}
                height={g.height}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                onPointerLeave={onLeave}
              />
            </svg>
          ) : (
            <div style={{ height: g.height }} />
          )}
          {tip && width > 0 ? (
            <HudTip
              x={(tip.x0 + tip.x1) / 2}
              y={8}
              dock
              width={width}
              tone={
                tip.m.net.current ? "signal" : g.kindOf(tip.m.net) === "hit" ? undefined : "flag"
              }
            >
              <b className="scan-tip-title">
                {nameOf(tip.m.net)}
                {tip.m.net.current ? " · you" : ""}
              </b>
              <TipRow k="Channel">
                {tip.m.net.channel} · {tip.m.net.widthEstimated ? "~" : ""}
                {tip.m.net.widthMHz} MHz
              </TipRow>
              <TipRow k="Signal">
                {tip.m.net.signalDbm !== undefined
                  ? `${minus(tip.m.net.signalDbm)} dBm · ${signalQuality(tip.m.net.signalDbm).label}`
                  : "not reported"}
              </TipRow>
              {tip.m.net.security ? <TipRow k="Security">{tip.m.net.security}</TipRow> : null}
            </HudTip>
          ) : null}
        </div>
      </div>

      {block && score ? (
        <TunerReadout
          block={block}
          score={score}
          hits={g.hits}
          mine={mine}
          isMine={g.isMine}
          isBest={g.isBest}
          caveat={g.caveat}
          hoveredIndex={active}
          indexOf={(net) => netIndex.get(net) ?? null}
          onHoverIndex={setListHover}
        />
      ) : null}
    </div>
  );
}

/** Over the drawing: the band, how many networks, the noise floor, and the key to its shapes and its load strip. */
function DeckBar({
  band,
  nets,
  noiseDbm,
}: {
  band: Band;
  nets: TunerNetwork[];
  noiseDbm?: number;
}) {
  return (
    <div className="tuner-deck-bar" aria-hidden>
      <span className="tuner-deck-spec">
        <span className="tuner-deck-band">{bandName(band)} spectrum</span>
        <span className="tuner-deck-sep">·</span>
        <span className="tuner-deck-meta">
          {nets.length} network{nets.length === 1 ? "" : "s"}
        </span>
        {noiseDbm !== undefined ? (
          <>
            <span className="tuner-deck-sep">·</span>
            <span className="tuner-deck-meta">floor {minus(noiseDbm)} dBm</span>
          </>
        ) : null}
      </span>
      <span className="tuner-deck-key">
        {nets.some((m) => m.net.current) ? (
          <span className="tuner-deck-item" data-kind="me">
            <i />
            You
          </span>
        ) : null}
        <span className="tuner-deck-item" data-kind="hit">
          <i />
          Collision
        </span>
        <span className="tuner-deck-item" data-kind="net">
          <i />
          Neighbour
        </span>
      </span>
      {/* The key to the load strip under the spectrum, beside the key to the shapes above it. */}
      <span
        className="tuner-deck-key tuner-legend"
        title="How busy each 20 MHz channel is, without your own network"
      >
        <span className="tuner-legend-name">Load</span>
        {CONGESTION_LEVELS.map((l) => (
          <span key={l} className="tuner-deck-item" data-level={l}>
            <i />
            {levelLabel(l)}
          </span>
        ))}
      </span>
    </div>
  );
}
