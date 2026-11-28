/**
 * The route trace's layout, decided from the analysed hops: which stretch of the path each hop is in and where a new
 * one begins (the gates you cross: your network, your ISP's carrier NAT, the public internet), how much wire sits
 * above each hop for the latency it adds (so a long link looks long), what kind of wire leads into it, the one or
 * two plain words said beside it, and when the trace sweep reaches it. Pure, so it is tested beside it.
 */
import { ANNOTATIONS, type HopRow } from "#src/scans/path-analysis.ts";

export type Zone = "home" | "carrier" | "internet" | "destination";

/**
 * Which stretch of the path a hop is in, from its address: private addresses are your network, 100.64/10 is your
 * ISP's carrier NAT, anything else answering is the internet, and the last hop, when it is the target, the
 * destination. A hop that did not answer has no address, so its zone is unknown.
 */
export function zoneOf(r: HopRow): Zone | undefined {
  if (r.isDestination) return "destination";
  if (r.silent || !r.ip) return undefined;
  if (r.isGateway || r.ip.cls === "private" || r.ip.cls === "link-local" || r.ip.cls === "loopback")
    return "home";
  if (r.ip.cls === "cgnat") return "carrier";
  return "internet";
}

/**
 * The hops on the latency trend: those that answered, less a spike the analysis calls an artefact (a router slow
 * to answer probes while the hops after it are faster), whose figure says nothing about the path.
 */
export function trendHops(rows: HopRow[]): number[] {
  return rows.flatMap((r, i) =>
    !r.silent && r.rtt !== undefined && !(r.jump !== undefined && r.jumpIsArtefact) ? [i] : [],
  );
}

export type GateZone = Exclude<Zone, "destination">;

export type NodeKind = "gateway" | "cgnat" | "hop" | "artefact" | "silent" | "destination";

/** The wire leading into a hop: measured, unmeasured (through a silent hop), a real jump, or real loss. */
export type WireKind = "line" | "gap" | "jump" | "loss";

export type TagTone = "signal" | "flag" | "ok" | "mute" | "accent";

export interface RunTag {
  text: string;
  tone: TagTone;
}

export interface RunStep {
  zone?: Zone;
  /** A stretch of the path that begins at this hop: the boundary drawn above it. */
  gate?: GateZone;
  kind: NodeKind;
  /** The wire into this hop, and out of it toward the next (none after the last). */
  wireIn: WireKind;
  wireOut?: WireKind;
  /** Latency this hop adds over the last hop on the trend, in ms; only for hops on it. */
  added?: number;
  /** Extra wire above the hop, in px, for the latency it adds. */
  stretch: number;
  /** A real jump: its size and the most fibre it could stand for. */
  jump?: { ms: number; km: number };
  tags: RunTag[];
  /** When the sweep reaches this hop, as a fraction of the sweep. */
  at: number;
}

/** What each gate says: the name of the stretch and one line on what changes there. */
export const GATE: Record<GateZone, { title: string; line: string }> = {
  home: {
    title: "Your network",
    line: "Private addresses. Only your own devices can see them; your router is the way out.",
  },
  carrier: {
    title: "Your ISP · carrier-grade NAT",
    line: "Many homes share one public IPv4 address here, so nothing on the internet can reach you inbound over IPv4.",
  },
  internet: {
    title: "Public internet",
    line: "Globally routable addresses from here on: your ISP's edge, then the networks it hands you to.",
  },
};

/** Px of wire per ms added, the most a single link may take, and the least a labelled jump needs. */
const PX_PER_MS = 2.4;
const STRETCH_MAX = 120;
const JUMP_MIN = 64;
/** Below this, added latency is noise and gets no extra wire. */
const STRETCH_FROM_MS = 4;
/** Light in fibre covers about 200 km per ms; a round trip's added ms is half that one way. */
const KM_PER_RTT_MS = 100;

const roundKm = (km: number) => {
  const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, km))) - 1);
  return Math.round(km / p) * p;
};

export function runLayout(rows: HopRow[], realLossFrom?: number): RunStep[] {
  const trend = new Set(trendHops(rows));
  const n = rows.length;

  // The latency the sweep has reached at each hop: the running highest on the trend line, carried over hops off it.
  const level: number[] = [];
  let high = 0;
  rows.forEach((r, i) => {
    if (trend.has(i) && r.rtt !== undefined) high = Math.max(high, r.rtt);
    level[i] = high;
  });
  // Hops off the trend line take the level between their neighbours, by position, so the sweep keeps moving.
  rows.forEach((_, i) => {
    if (trend.has(i)) return;
    const prev = [...trend].filter((t) => t < i).pop();
    const next = [...trend].find((t) => t > i);
    const a = prev !== undefined ? (level[prev] ?? 0) : 0;
    if (next === undefined) return;
    const b = level[next] ?? a;
    const from = prev ?? -1;
    level[i] = a + ((b - a) * (i - from)) / (next - from);
  });
  const end = Math.max(0, ...level);

  const answeringAfter = (i: number) => rows.slice(i + 1).some((r) => !r.silent);
  let lastZone: Zone | undefined;
  let lastLevel = 0;

  const steps = rows.map((r, i): RunStep => {
    const zone = zoneOf(r);
    const gate = zone && zone !== "destination" && zone !== lastZone ? zone : undefined;
    if (zone && zone !== "destination") lastZone = zone;

    const artefact = r.jump !== undefined && r.jumpIsArtefact === true;
    const realJump = r.jump !== undefined && !r.jumpIsArtefact;
    const kind: NodeKind = r.silent
      ? "silent"
      : r.isDestination
        ? "destination"
        : r.isGateway
          ? "gateway"
          : r.ip?.cls === "cgnat"
            ? "cgnat"
            : artefact
              ? "artefact"
              : "hop";

    const lossy = realLossFrom !== undefined && r.hop.n >= realLossFrom && !r.silent;
    const wireIn: WireKind = lossy ? "loss" : r.silent ? "gap" : realJump ? "jump" : "line";

    let added: number | undefined;
    let stretch = 0;
    let jump: RunStep["jump"];
    if (trend.has(i)) {
      added = Math.max(0, (level[i] ?? 0) - lastLevel);
      lastLevel = level[i] ?? lastLevel;
      if (added >= STRETCH_FROM_MS) stretch = Math.min(STRETCH_MAX, added * PX_PER_MS);
      if (realJump && r.jump !== undefined) {
        stretch = Math.max(stretch, JUMP_MIN);
        jump = { ms: Math.round(r.jump), km: roundKm(r.jump * KM_PER_RTT_MS) };
      }
    }

    const tags: RunTag[] = [];
    if (r.isGateway) tags.push({ text: "Your router", tone: "signal" });
    if (r.ip?.cls === "cgnat") tags.push({ text: "Carrier NAT", tone: "flag" });
    if (r.isDestination) tags.push({ text: "Destination", tone: "ok" });
    if (r.silent)
      tags.push(
        answeringAfter(i)
          ? { text: "No reply, still forwards", tone: "mute" }
          : { text: "No reply", tone: "mute" },
      );
    if (artefact) tags.push({ text: "Slow to answer, not the path", tone: "flag" });
    if (r.hop.note?.startsWith("!"))
      tags.push({ text: ANNOTATIONS[r.hop.note] ?? `Error ${r.hop.note}`, tone: "accent" });
    if (!r.silent && r.lost > 0)
      tags.push(
        lossy
          ? { text: `${r.hop.mtr?.lossPct ?? 0}% lost, real loss`, tone: "accent" }
          : { text: `${r.lost} of ${r.probes} unanswered`, tone: "mute" },
      );
    if (r.hop.alsoIps.length)
      tags.push({ text: `Splits across ${r.hop.alsoIps.length + 1} links`, tone: "mute" });

    const at =
      n === 0 ? 1 : end > 0 ? 0.35 * ((i + 1) / n) + 0.65 * ((level[i] ?? 0) / end) : (i + 1) / n;

    return { zone, gate, kind, wireIn, added, stretch, jump, tags: tags.slice(0, 2), at };
  });

  steps.forEach((s, i) => {
    s.wireOut = steps[i + 1]?.wireIn;
  });
  return steps;
}

/** The sweep's length in seconds: longer for longer paths, never a wait. */
export const sweepSeconds = (hops: number) => Math.min(4.2, Math.max(2.4, 1.6 + hops * 0.12));
