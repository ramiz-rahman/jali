/**
 * The M-Lab comparison's rules, with no network: the places to test, M-Lab's locate reply and its ndt7 measurement
 * messages, the upload's message sizes, and an upload's windows from what the server counted. The run is in mlab.ts.
 *
 * ndt7 is M-Lab's test: one WebSocket per direction, up to ten seconds each, with the server reporting its kernel's TCP
 * figures as it goes (https://github.com/m-lab/ndt-server/blob/main/spec/ndt7-protocol.md).
 */
import { mbps, RUN } from "./connection-model";

export const MLAB = {
  locate: "https://locate.measurementlab.net/v2/nearest/ndt/ndt7",
  protocol: "net.measurementlab.ndt.v7",
  /** M-Lab asks clients to name themselves, so it can tell their tests apart. */
  clientName: "jali-netrunner",
  /**
   * Each direction stops once its rate settles (as the main test's does), or at these limits. The data limit gives a
   * gigabit link about two and a half seconds, past TCP's ramp-up; the consent dialog states the most a run can use.
   */
  maxMs: 8000,
  maxBytes: 150_000_000,
  /** Upload messages, per the spec's appendix: start at 8 KiB, double while small next to the total, up to 16 MiB. */
  firstMessage: 1 << 13,
  largestMessage: 1 << 24,
  /** Keep this much queued in the browser, so the socket never runs dry between sends. */
  queueBytes: 8 << 20,
  /** M-Lab's data policy, quoted in the consent dialog. */
  privacy: "https://www.measurementlab.net/privacy/",
} as const;

/** A place to test: the nearest M-Lab server, or the nearest to a country (which may be over its border). */
export interface Place {
  id: string;
  label: string;
  country?: string;
}

export const PLACES: readonly Place[] = [
  { id: "nearest", label: "Nearest to you" },
  { id: "SG", label: "Singapore", country: "SG" },
  { id: "JP", label: "Japan", country: "JP" },
  { id: "DE", label: "Germany", country: "DE" },
  { id: "GB", label: "United Kingdom", country: "GB" },
  { id: "US", label: "United States", country: "US" },
  { id: "AU", label: "Australia", country: "AU" },
  { id: "BR", label: "Brazil", country: "BR" },
];

export const DEFAULT_PLACES = ["nearest", "SG", "DE", "US"];

/** The most a run of `places` can move: both directions at their limit, at every place. */
export const mostBytes = (places: number) => places * 2 * MLAB.maxBytes;

export function locateUrl(place: Place): string {
  const url = new URL(MLAB.locate);
  if (place.country) url.searchParams.set("country", place.country);
  url.searchParams.set("client_name", MLAB.clientName);
  return url.href;
}

/** The server a locate reply chose: its name, where it is, and its signed test URLs. */
export interface Server {
  machine: string;
  city: string;
  country: string;
  download: string;
  upload: string;
}

export function parseLocate(text: string): Server {
  const reply = JSON.parse(text) as {
    results?: {
      machine?: string;
      location?: { city?: string; country?: string };
      urls?: Record<string, string>;
    }[];
  };
  const first = reply.results?.[0];
  const download = first?.urls?.["wss:///ndt/v7/download"];
  const upload = first?.urls?.["wss:///ndt/v7/upload"];
  if (!first?.machine || !download || !upload)
    throw new Error("M-Lab did not name a server with ndt7 test URLs.");
  return {
    machine: first.machine,
    city: first.location?.city || "Unknown city",
    country: first.location?.country || "",
    download,
    upload,
  };
}

/** What one of the server's measurement messages says, in ms and bytes. */
export interface Measurement {
  /** Since the test began, when its TCP figures were read. */
  ms?: number;
  /** The lowest round trip the server's kernel has seen on this connection. */
  minRtt?: number;
  /** Bytes the server received (an upload) or had acknowledged (a download). */
  bytesReceived?: number;
  bytesAcked?: number;
}

export function parseMeasurement(text: string): Measurement | undefined {
  let m: { TCPInfo?: Record<string, unknown> };
  try {
    m = JSON.parse(text) as typeof m;
  } catch {
    return undefined;
  }
  const tcp = m.TCPInfo;
  if (!tcp) return undefined;
  const num = (key: string) => {
    const v = tcp[key];
    return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
  };
  const us = (key: string) => {
    const v = num(key);
    return v === undefined ? undefined : v / 1000;
  };
  return {
    ms: us("ElapsedTime"),
    minRtt: us("MinRTT"),
    bytesReceived: num("BytesReceived"),
    bytesAcked: num("BytesAcked"),
  };
}

/** The next upload message's size: double it while it is under a sixteenth of what has been sent. */
export function nextMessage(size: number, sent: number): number {
  return size >= MLAB.largestMessage || size >= sent / 16 ? size : size * 2;
}

/**
 * An upload's windows from the server's counts: its cumulative bytes received at each measurement, read off at every
 * window boundary (in a straight line between measurements), as Mbps per window. What the server received, not what
 * the browser queued.
 */
export function serverWindows(samples: readonly { ms: number; bytes: number }[]): number[] {
  const at = (t: number) => {
    let before = { ms: 0, bytes: 0 };
    for (const s of samples) {
      if (s.ms >= t) {
        const span = s.ms - before.ms;
        return span > 0
          ? before.bytes + ((s.bytes - before.bytes) * (t - before.ms)) / span
          : s.bytes;
      }
      before = s;
    }
    return before.bytes;
  };
  const last = samples.at(-1)?.ms ?? 0;
  const windows: number[] = [];
  for (let t = 0; t + RUN.windowMs <= last; t += RUN.windowMs)
    windows.push(mbps(at(t + RUN.windowMs) - at(t), RUN.windowMs) ?? 0);
  return windows;
}
