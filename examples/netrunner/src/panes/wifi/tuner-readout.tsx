/**
 * What the tuner's window rests on, in words: the block, how busy it is against where you are now, and who collides
 * with it, loudest first. Pointing at a network here lights its bell in the drawing, and the other way round.
 */
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Readout } from "#src/vendor/cyberspec/components/ui/readout.tsx";
import {
  congestionLabel,
  congestionLevel,
  nameOf,
  type Block,
  type Candidate,
  type CongestionLevel,
} from "#src/scans/channels.ts";
import type { WifiNetwork } from "#src/scans/types.ts";
import { minus } from "#src/format.ts";
import { Decoded } from "#src/ui/molecules/decoded.tsx";
import { blockTag, type Hit } from "./tuner-model";

/** A level's tone in the readout. */
const LEVEL_TONE: Record<CongestionLevel, "ok" | "signal" | "flag" | "accent"> = {
  clear: "ok",
  light: "signal",
  busy: "flag",
  congested: "accent",
};

const HIT_ROWS = 4;
const METER_CELLS = 10;

export function TunerReadout({
  block,
  score,
  hits,
  mine,
  isMine,
  isBest,
  caveat,
  hoveredIndex,
  indexOf,
  onHoverIndex,
}: {
  block: Block;
  score: Candidate;
  hits: Hit[];
  mine?: Candidate;
  isMine: boolean;
  isBest: boolean;
  caveat?: { tone: "flag" | "ok"; text: string };
  hoveredIndex: number | null;
  indexOf: (net: WifiNetwork) => number | null;
  onHoverIndex: (index: number | null) => void;
}) {
  const lvl = congestionLevel(score.congestion);
  const tone = LEVEL_TONE[lvl];
  const maxCost = Math.max(0.0001, ...hits.map((h) => h.cost));
  const delta = mine && !isMine ? score.congestion - mine.congestion : undefined;
  const litCells = Math.round((score.congestion / 100) * METER_CELLS);

  return (
    <div className="tuner-read" data-level={lvl}>
      <div className="tuner-id">
        <span className="tuner-kicker">Tuned to</span>
        <Decoded className="tuner-block" as="strong">
          {blockTag(block)}
        </Decoded>
        <span className="tuner-meta">
          <span className="mono">
            {block.widthMHz} MHz · {block.span.lowMHz}–{block.span.highMHz} MHz
          </span>
          {isMine ? <Badge tone="signal">You</Badge> : null}
          {isBest ? <Badge tone="flag">Best</Badge> : null}
          {block.dfs ? <Badge tone="accent">DFS</Badge> : null}
        </span>
      </div>

      <div className="tuner-load" data-level={lvl}>
        <Readout
          label="Congestion"
          value={score.congestion}
          unit="%"
          size="md"
          tone={tone}
          delta={delta}
        />
        <div className="tuner-load-state">
          <span className="tuner-level">{congestionLabel(score.congestion)}</span>
          <span className="tuner-meter" aria-hidden>
            {Array.from({ length: METER_CELLS }, (_, i) => (
              <i key={i} data-lit={i < litCells ? "" : undefined} />
            ))}
          </span>
        </div>
        <span className="tuner-vs">
          {isMine
            ? "where you are now, without your own network"
            : mine
              ? `against ${mine.congestion}% where you are now`
              : "without your own network"}
        </span>
      </div>

      <div className="tuner-hits">
        <div className="tuner-hits-head">
          <span className="tuner-kicker">
            {hits.length ? `Collides with ${hits.length}` : "Collides with nothing"}
          </span>
          {hits.length ? <span className="tuner-hits-cols">signal · overlap · impact</span> : null}
        </div>
        {hits.length ? (
          <ul className="tuner-hit-list">
            {hits.slice(0, HIT_ROWS).map((h) => {
              const idx = indexOf(h.net);
              const active = idx !== null && idx === hoveredIndex;
              return (
                <li
                  key={`${h.net.bssid ?? ""}${nameOf(h.net)}${h.net.channel}`}
                  data-hover={active ? "" : undefined}
                  onPointerEnter={() => onHoverIndex(idx)}
                  onPointerLeave={() => onHoverIndex(null)}
                >
                  <span className="tuner-hit-who">
                    <span className="tuner-hit-name">{nameOf(h.net)}</span>
                  </span>
                  <span className="tuner-hit-dbm mono">
                    {h.net.signalDbm !== undefined ? `${minus(h.net.signalDbm)} dBm` : "?"}
                  </span>
                  <span className="tuner-hit-how">
                    {h.partial ? `partial, ${h.overlapMHz} MHz` : "full overlap"}
                  </span>
                  <span className="tuner-hit-bar" aria-hidden>
                    <span style={{ width: `${Math.max(10, (h.cost / maxCost) * 100)}%` }} />
                  </span>
                </li>
              );
            })}
            {hits.length > HIT_ROWS ? (
              <li className="tuner-hit-more">and {hits.length - HIT_ROWS} quieter</li>
            ) : null}
          </ul>
        ) : (
          <p className="tuner-clear">No network in the scan overlaps these MHz. Clean air.</p>
        )}
      </div>

      {caveat ? (
        <p className="tuner-caveat" data-tone={caveat.tone}>
          {caveat.text}
        </p>
      ) : null}
    </div>
  );
}
