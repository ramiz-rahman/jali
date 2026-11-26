/**
 * Your link on one scale: received signal strength from −100 to −30 dBm, banded by what each stretch buys you, with
 * the noise floor and your signal marked on it. Two markers run down through the scale, the noise floor's and yours,
 * each ending at its name; a bracket between their tops gives the headroom in dB (SNR), and below the noise floor
 * the scale is hatched out, since nothing there gets through. Where a marker would cover a ruler figure, the figure
 * gives way. The whole of it is said once as the gauge's accessible name.
 */
import type { CSSProperties } from "react";
import { minus } from "#src/format.ts";

const MIN = -100;
const MAX = -30;
const ZONES: { from: number; to: number; name: string }[] = [
  { from: -100, to: -85, name: "Unusable" },
  { from: -85, to: -75, name: "Poor" },
  { from: -75, to: -67, name: "Weak" },
  { from: -67, to: -60, name: "Fair" },
  { from: -60, to: -50, name: "Good" },
  { from: -50, to: -30, name: "Excellent" },
];

const TICKS: { dbm: number; minor?: boolean; edge?: "start" | "end" }[] = [
  { dbm: -100, edge: "start" },
  { dbm: -85, minor: true },
  { dbm: -75, minor: true },
  { dbm: -67 },
  { dbm: -60, minor: true },
  { dbm: -50 },
  { dbm: -30, edge: "end" },
];

/** How close, in % of the scale, a ruler figure may sit to a marker: closer than the first it always gives way, and
 *  closer than the second it gives way when the gauge is narrow. */
const COVERED = 3;
const NEAR = 6;

const pct = (dbm: number) => ((Math.min(MAX, Math.max(MIN, dbm)) - MIN) / (MAX - MIN)) * 100;

export function LinkGauge({ signalDbm, noiseDbm }: { signalDbm: number; noiseDbm?: number }) {
  const snr = noiseDbm !== undefined ? signalDbm - noiseDbm : undefined;
  const zone =
    ZONES.find((z) => signalDbm >= z.from && signalDbm < z.to) ?? ZONES[ZONES.length - 1]!;
  const sigPct = pct(signalDbm);
  const noisePct = noiseDbm !== undefined ? pct(noiseDbm) : undefined;
  const crowded = noisePct !== undefined && Math.abs(sigPct - noisePct) < 16;
  // The bottom band's name sits between the floor and the band's end; when that is short, a narrow gauge drops it.
  const floorTight = noisePct !== undefined && pct(ZONES[0]!.to) - noisePct < 14;
  const gap = (at: number) =>
    Math.min(Math.abs(at - sigPct), noisePct !== undefined ? Math.abs(at - noisePct) : Infinity);

  return (
    <div
      className="link-gauge"
      role="img"
      aria-label={`Signal ${minus(signalDbm)} dBm, ${zone.name.toLowerCase()}${
        noiseDbm !== undefined
          ? `; noise floor ${minus(noiseDbm)} dBm, your signal ${snr} dB above it`
          : ""
      }. Video calls need −67 dBm or better.`}
      data-crowded={crowded ? "" : undefined}
      data-headroom={snr !== undefined && snr > 0 ? "" : undefined}
      data-floor-tight={floorTight ? "" : undefined}
      style={
        {
          "--sig": `${sigPct}%`,
          "--noise": `${noisePct ?? 0}%`,
          "--snr-mid": `${((noisePct ?? 0) + sigPct) / 2}%`,
        } as CSSProperties
      }
    >
      <div className="lg-over" aria-hidden>
        {snr !== undefined && snr > 0 ? (
          <>
            <span className="lg-snr" />
            <span className="lg-snr-label">
              <b>{snr} dB</b>
              <span> over noise</span>
            </span>
          </>
        ) : null}
      </div>

      <div className="lg-track" aria-hidden>
        {ZONES.map((z) => (
          <span
            key={z.name}
            className="lg-zone"
            data-zone={z.name.toLowerCase()}
            data-on={z === zone ? "" : undefined}
            style={{ flexGrow: z.to - z.from }}
          >
            <span className="lg-zone-label">{z.name}</span>
          </span>
        ))}
        {noisePct !== undefined ? <span className="lg-floor" /> : null}
      </div>

      <div className="lg-ruler" aria-hidden>
        {TICKS.map((t) => (
          <span
            key={t.dbm}
            className="lg-tick"
            data-minor={t.minor ? "" : undefined}
            data-edge={t.edge}
            data-covered={gap(pct(t.dbm)) < COVERED ? "" : undefined}
            data-near={gap(pct(t.dbm)) < NEAR ? "" : undefined}
            style={{ left: `${pct(t.dbm)}%` }}
          >
            {minus(t.dbm)}
          </span>
        ))}
      </div>

      <div className="lg-under" aria-hidden>
        {noiseDbm !== undefined ? (
          <span className="lg-noise-label">noise {minus(noiseDbm)}</span>
        ) : null}
        <span className="lg-sig-label">You</span>
      </div>

      {noisePct !== undefined ? <span className="lg-mark lg-noise" aria-hidden /> : null}
      <span className="lg-mark lg-sig" aria-hidden />
    </div>
  );
}
