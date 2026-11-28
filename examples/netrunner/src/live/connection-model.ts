/**
 * The connection measurement's rules, with no network: the run's limits, how a transfer is metered and when it stops,
 * decoding Cloudflare's trace and Server-Timing, the latency statistics and the bufferbloat grade. The requests are in
 * http.ts, the run in connection.ts.
 *
 * Checked against links of known speed, delay, loss and router queue in testbed/ (its README says how).
 */

/** What a run does, quoted by the pane so its copy can't drift from it. */
export const RUN = {
  /** Idle latency samples taken before the transfers. */
  idleSamples: 20,
  /** Pause between latency samples during a transfer. */
  probeGapMs: 100,
  /** A transfer is counted in windows of this length. */
  windowMs: 500,
  /** TCP's ramp-up: windows, upload requests and latency samples in a transfer's first second are left out. */
  rampMs: 1000,
  /**
   * A direction stops once this many windows in a row after the ramp-up agree (`agree`), and its latency under load
   * has stopped rising (`latencySettled`): a link runs at full rate as soon as the router's queue holds anything, but
   * the queue, and the delay it adds, can go on growing for seconds after.
   */
  settleWindows: 4,
  /** Latency has settled when the median of the last this-many loaded samples is within the band of the ones before. */
  settleSamples: 5,
  /** That band: this many ms, or `settleBand` of the earlier median, whichever is wider. */
  settleLatencyMs: 5,
  /** Agreeing: every value within this share of their mean, and the last within half of it of the first. */
  settleBand: 0.1,
  /** Or at these limits, whichever comes first. */
  maxMs: 10_000,
  maxBytes: 300_000_000,
  /** Each download request: Cloudflare refuses 100 MB or more. */
  downloadRequestBytes: 99_000_000,
  /**
   * Each direction runs on this many connections side by side: an upload connection waits for each reply with its link
   * idle, so another keeps sending; and several connections get through loss better than one, as the line would.
   */
  connections: 2,
  /**
   * Each upload connection sends requests back to back, sized to take about this long at its last rate, within the
   * first and largest sizes. Long, because each new request can restart TCP's slow start (Linux and macOS restart it
   * after an idle round trip), which on a long path costs seconds.
   */
  uploadTargetMs: 4000,
  uploadFirstBytes: 1_000_000,
  uploadLargestBytes: 64_000_000,
} as const;

/** The samples a bufferbloat grade needs: idle, and completed pings under load in each direction. */
export const ENOUGH = { idle: 10, loaded: 3 } as const;

/** Why a direction stopped: its rate settled, or it reached the time or data limit. */
export type StopReason = "settled" | "time" | "bytes";

/** One direction's transfer, as it runs and once it has stopped. */
export interface Throughput {
  /** Mbps in each completed window, in order. */
  windows: number[];
  /** Bytes counted, and ms since counting started. */
  bytes: number;
  ms: number;
  /** The result: `rateOf` its windows (an upload's are `confirmedWindows`). */
  rate: number | undefined;
  /** Absent while it runs, and when it was cut short (cancelled or failed). */
  stop?: StopReason;
}

/**
 * Whether rates agree: each within `settleBand` of their mean, and no trend, so a rate still creeping up (as TCP's does
 * after slow start on a long path) isn't taken for a plateau.
 */
export function agree(values: readonly number[]): boolean {
  const first = values[0];
  const last = values.at(-1);
  if (first === undefined || last === undefined) return false;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return (
    mean > 0 &&
    values.every((v) => Math.abs(v - mean) <= RUN.settleBand * mean) &&
    Math.abs(last - first) <= (RUN.settleBand / 2) * mean
  );
}

/** Whether the last `settleWindows` windows after the ramp-up agree. */
export function settled(windows: readonly number[]): boolean {
  const ramp = RUN.rampMs / RUN.windowMs;
  return windows.length - RUN.settleWindows >= ramp && agree(windows.slice(-RUN.settleWindows));
}

/** Whether latency under load has stopped rising: the last `settleSamples` agree with the `settleSamples` before. */
export function latencySettled(samples: readonly number[]): boolean {
  const n = RUN.settleSamples;
  if (samples.length < 2 * n) return false;
  const recent = median(samples.slice(-n)) ?? 0;
  const before = median(samples.slice(-2 * n, -n)) ?? 0;
  return Math.abs(recent - before) <= Math.max(RUN.settleLatencyMs, RUN.settleBand * before);
}

/** A transfer's rate: the median window after the ramp-up, or of every window, or of the bytes so far. */
export function rateOf(windows: readonly number[], bytes: number, ms: number): number | undefined {
  const past = windows.slice(RUN.rampMs / RUN.windowMs);
  return median(past.length ? past : windows) ?? mbps(bytes, ms);
}

/** An upload request that completed: which connection sent it, when it was sent and answered (ms), and its size. */
export interface Sent {
  connection: number;
  start: number;
  end: number;
  bytes: number;
}

/**
 * An upload's windows, from what the server confirmed: each completed request's bytes spread evenly over the time it
 * took, summed across connections, from `from` (when the upload began) to the last moment every connection has
 * confirmed. Not the browser's progress events, which count bytes as they enter its send buffer (in jumps of about
 * 512 KB in Chrome, and running ahead of the link as the buffer grows).
 */
export function confirmedWindows(
  sent: readonly Sent[],
  from: number,
  connections: number,
): number[] {
  const confirmedTo = Math.min(
    ...Array.from({ length: connections }, (_, c) =>
      Math.max(-Infinity, ...sent.filter((r) => r.connection === c).map((r) => r.end)),
    ),
  );
  const windows: number[] = [];
  for (let at = from; at + RUN.windowMs <= confirmedTo; at += RUN.windowMs) {
    let bytes = 0;
    for (const r of sent) {
      const overlap = Math.min(r.end, at + RUN.windowMs) - Math.max(r.start, at);
      if (overlap > 0) bytes += (r.bytes * overlap) / (r.end - r.start);
    }
    windows.push(mbps(bytes, RUN.windowMs) ?? 0);
  }
  return windows;
}

/** A connection's next upload request: about `uploadTargetMs` at its last request's rate, in whole megabytes. */
export function nextUploadBytes(last: Sent | undefined): number {
  const rate = last ? (mbps(last.bytes, last.end - last.start) ?? 0) : 0;
  const bytes = Math.round((rate * 1e6 * RUN.uploadTargetMs) / 8 / 1000 / 1e6) * 1e6;
  return Math.min(RUN.uploadLargestBytes, Math.max(RUN.uploadFirstBytes, bytes));
}

/**
 * Counts one direction's bytes into windows as they arrive. `start` is when counting begins: the first byte if left
 * out (a download, so the wait for the first byte isn't counted), or when the request was sent (an upload). With
 * `settles` false (an upload, which settles by its confirmed windows), it stops only at the data limit.
 */
export function meter(start?: number, settles = true) {
  let from = start;
  let bytes = 0;
  let inWindow = 0;
  let last = start ?? 0;
  const windows: number[] = [];
  return {
    /**
     * Counts `n` bytes that arrived at `now` (ms). Returns whether a window closed, so a caller can publish once per
     * window rather than once per chunk, and the reason to stop, if there is one.
     */
    add(n: number, now: number): { closed: boolean; stop?: StopReason } {
      from ??= now;
      last = Math.max(last, now);
      const index = Math.floor((now - from) / RUN.windowMs);
      let closed = false;
      while (windows.length < index) {
        windows.push(mbps(inWindow, RUN.windowMs) ?? 0);
        inWindow = 0;
        closed = true;
      }
      inWindow += n;
      bytes += n;
      const stop: StopReason | undefined =
        settles && closed && settled(windows)
          ? "settled"
          : bytes >= RUN.maxBytes
            ? "bytes"
            : undefined;
      return { closed, stop };
    },
    read(stop?: StopReason): Throughput {
      const ms = from === undefined ? 0 : last - from;
      return { windows: [...windows], bytes, ms, rate: rateOf(windows, bytes, ms), stop };
    },
  };
}

export type Trace = Record<string, string>;

export function parseTrace(text: string): Trace {
  const values: Trace = {};
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf("=");
    if (at > 0) values[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  if (!values.ip || !values.http)
    throw new Error("The trace did not contain an IP address and HTTP version.");
  return values;
}

export function keyExchange(value: string | undefined): string {
  return value === "X25519MLKEM768"
    ? "X25519MLKEM768 · hybrid post-quantum: X25519 + ML-KEM-768"
    : (value ?? "Not reported");
}

export function median(values: readonly number[]): number | undefined {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  const lower = sorted[middle - 1];
  return upper === undefined
    ? undefined
    : sorted.length % 2 || lower === undefined
      ? upper
      : (lower + upper) / 2;
}

/** Nearest-rank p90; jitter is mean absolute consecutive difference, not standard deviation. */
export function latencyStats(samples: readonly number[]) {
  if (!samples.length) return undefined;
  const sorted = [...samples].sort((a, b) => a - b);
  const differences = samples.slice(1).map((value, i) => Math.abs(value - (samples[i] ?? value)));
  return {
    median: median(samples) ?? 0,
    min: sorted[0] ?? 0,
    p90: sorted[Math.ceil(sorted.length * 0.9) - 1] ?? 0,
    jitter: differences.length ? differences.reduce((a, b) => a + b, 0) / differences.length : 0,
    count: samples.length,
  };
}

/** Decimal megabits per second; an invalid interval must never become an infinite readout. */
export function mbps(bytes: number, durationMs: number): number | undefined {
  return bytes >= 0 && durationMs > 0 ? (bytes * 8) / (durationMs * 1000) : undefined;
}

export function bufferGrade(addedMs: number): "A" | "B" | "C" | "D" | "E" | "F" {
  if (addedMs < 5) return "A";
  if (addedMs < 30) return "B";
  if (addedMs < 60) return "C";
  if (addedMs < 100) return "D";
  if (addedMs <= 200) return "E";
  return "F";
}

export type TcpStats = Partial<
  Record<"rtt" | "min_rtt" | "rtt_var" | "cwnd" | "retrans" | "lost" | "delivery_rate", number>
>;

export function parseServerTiming(header: string): TcpStats | undefined {
  const description = /(?:^|,)\s*cfL4\s*;\s*desc="([^"]+)"/i.exec(header)?.[1];
  if (!description) return undefined;
  const params = new URLSearchParams(description.replace(/^\?/, ""));
  const stats: TcpStats = {};
  for (const field of [
    "rtt",
    "min_rtt",
    "rtt_var",
    "cwnd",
    "retrans",
    "lost",
    "delivery_rate",
  ] as const) {
    const raw = params.get(field);
    const value = raw === null || raw === "" ? NaN : Number(raw);
    if (Number.isFinite(value) && value >= 0)
      stats[field] = field.includes("rtt") ? value / 1000 : value;
  }
  return Object.keys(stats).length ? stats : undefined;
}

/** What the HTTP/3 experiment saw: already on it, switched to it, stayed on HTTP/2, or nothing to go on. */
export type H3Outcome = "already" | "switched" | "stayed" | "unobserved";

export const H3_TEXT: Record<H3Outcome, string> = {
  already: "Your browser already uses HTTP/3 (QUIC over UDP).",
  switched: "Your browser switched to HTTP/3 (QUIC over UDP).",
  stayed:
    "Stayed on HTTP/2: UDP 443 may be blocked on this network, or the browser hasn't upgraded yet.",
  unobserved:
    "HTTP/3 was not observed. The trace requests may have failed, or this browser has not upgraded yet.",
};

/** Whether the outcome is HTTP/3 in use. */
export const onH3 = (o: H3Outcome) => o === "already" || o === "switched";

export function h3Outcome(before: string | undefined, after: readonly string[]): H3Outcome {
  if (before === "http/3") return "already";
  if (after.includes("http/3")) return "switched";
  if (before === "http/2" && after.includes("http/2")) return "stayed";
  return "unobserved";
}

/** Latency under load in one direction: its median, and what it adds to idle once there are enough samples. */
export interface Loaded {
  median: number | undefined;
  count: number;
  added: number | undefined;
}

/**
 * Bufferbloat from the three series: idle, and pings during download and upload. `worst` is the larger loaded
 * median less idle, graded only when every series has enough samples (ENOUGH).
 */
export function bufferbloat(
  idle: readonly number[],
  down: readonly number[],
  up: readonly number[],
) {
  const base = latencyStats(idle);
  const enoughIdle = base !== undefined && idle.length >= ENOUGH.idle;
  const loaded = (samples: readonly number[]): Loaded => {
    const m = median(samples);
    return {
      median: m,
      count: samples.length,
      added:
        enoughIdle && m !== undefined && samples.length >= ENOUGH.loaded
          ? m - base.median
          : undefined,
    };
  };
  const d = loaded(down);
  const u = loaded(up);
  const worst =
    d.added !== undefined && u.added !== undefined ? Math.max(d.added, u.added) : undefined;
  return { idle: base, down: d, up: u, worst };
}
