/**
 * The connection measurement: Cloudflare's trace, read when the pane opens, and a run the person starts (idle
 * latency, download and upload with latency under load, then the HTTP/3 experiment). It lives for the session, in
 * `connectionStore`, so every Connection pane shows the same run and a lesson can read it.
 *
 * Each direction runs until its rate settles or it reaches a limit (RUN), counted in half-second windows: a download
 * as its bytes arrive, an upload from what the server confirmed. Latency is probed on a host of its own, so a probe
 * never waits behind the transfer on the same connection: it measures the path's queue, which is what bufferbloat is.
 */
import { createStore, IDLE, LOADING, type Remote } from "#src/store.ts";
import {
  confirmedWindows,
  h3Outcome,
  latencySettled,
  H3_TEXT,
  meter,
  nextUploadBytes,
  onH3,
  parseServerTiming,
  parseTrace,
  rateOf,
  RUN,
  settled,
  type H3Outcome,
  type Sent,
  type TcpStats,
  type Throughput,
  type Trace,
} from "./connection-model";
import { delay, download, failure, fresh, request, SPEED, upload, type Failure } from "./http";
import { freeLink, takeLink } from "./link";

/** The stages of a run, in order. */
export type Stage = "idle" | "download" | "upload" | "h3";

export type Direction = "download" | "upload";

export const STAGE_TITLE: Record<Stage, string> = {
  idle: `Idle latency · ${RUN.idleSamples} requests`,
  download: "Download + loaded latency",
  upload: "Upload + loaded latency",
  h3: "HTTP/3 upgrade experiment",
};

/** A stage's name where a failure names it: short, since stages that failed alike are listed together. */
const STAGE_NAME: Record<Stage, string> = {
  idle: "Idle latency",
  download: "Download",
  upload: "Upload",
  h3: "HTTP/3 check",
};

/**
 * Where latency is probed: Cloudflare's trace on its resolver's host, which is served at the edge and shares no
 * connection with the speed host. If that host is blocked, the speed host itself, where HTTP/1.1 still gives a probe
 * its own connection while a transfer holds one.
 */
export const PROBES = [
  { host: "one.one.one.one", url: "https://one.one.one.one/cdn-cgi/trace" },
  { host: "speed.cloudflare.com", url: `${SPEED}/__down?bytes=0` },
] as const;
export type Probe = (typeof PROBES)[number];

export type RunLog = {
  id: string;
  text: string;
  time: string;
  kind: "sys" | "ok" | "warn" | "err";
  /** The stage it was written in, so a pane can show one stage's lines. */
  stage?: Stage;
};

export type ConnectionSession = {
  /** `unreachable`: neither latency host answered, so the run stopped there (the rest goes to Cloudflare too). */
  status: "idle" | "running" | "complete" | "cancelled" | "unreachable";
  /** The stage running now. */
  stage?: Stage;
  trace: Remote<Trace>;
  /** Where this run's latency samples went. */
  probe?: Probe;
  idle: number[];
  downloadLatency: number[];
  uploadLatency: number[];
  transfers: Partial<Record<Direction, Throughput>>;
  tcp?: TcpStats;
  log: RunLog[];
  errors: Failure[];
  h3?: H3Outcome;
  finishedAt?: string;
};

const EMPTY_RUN = {
  stage: undefined,
  probe: undefined,
  idle: [],
  downloadLatency: [],
  uploadLatency: [],
  transfers: {},
  tcp: undefined,
  log: [],
  errors: [],
  h3: undefined,
  finishedAt: undefined,
} satisfies Partial<ConnectionSession>;

export const connectionStore = createStore<ConnectionSession>({
  status: "idle",
  trace: IDLE,
  ...EMPTY_RUN,
});

const session = () => connectionStore.get();
const publish = (patch: Partial<ConnectionSession>) =>
  connectionStore.update((s) => ({ ...s, ...patch }));

/** What the run is doing, in a few words. */
export function phaseOf(s: ConnectionSession): string {
  switch (s.status) {
    case "idle":
      return "Ready";
    case "running":
      return s.stage ? STAGE_TITLE[s.stage] : "Starting";
    case "complete":
      return s.errors.length ? "Finished with unavailable stages" : "Complete";
    case "cancelled":
      return "Cancelled · partial results retained";
    case "unreachable":
      return "Cloudflare unreachable";
  }
}

function log(text: string, kind: RunLog["kind"] = "sys") {
  const { log: lines, stage } = session();
  publish({
    log: [
      ...lines,
      { id: String(lines.length), text, kind, stage, time: new Date().toLocaleTimeString() },
    ],
  });
}

let tracePending: Promise<void> | undefined;

export function loadTrace(): Promise<void> {
  if (tracePending) return tracePending;
  publish({ trace: LOADING });
  tracePending = request(fresh(`${SPEED}/cdn-cgi/trace`), new AbortController().signal)
    .then((result) => publish({ trace: { status: "ready", data: parseTrace(result.text) } }))
    .catch((error: unknown) => publish({ trace: { status: "failed", error: failure(error) } }))
    .finally(() => {
      tracePending = undefined;
    });
  return tracePending;
}

let controller: AbortController | undefined;

export function cancelConnection() {
  controller?.abort();
}

async function ping(signal: AbortSignal) {
  const probe = session().probe ?? PROBES[0];
  const result = await request(fresh(probe.url), signal, {}, probe === PROBES[0], 8_000);
  const tcp = parseServerTiming(result.serverTiming);
  if (tcp) publish({ tcp });
  return result;
}

/** Opens the probe connection on the first host that answers; its handshake isn't a sample. */
async function chooseProbe(signal: AbortSignal) {
  for (const probe of PROBES) {
    publish({ probe });
    try {
      const result = await ping(signal);
      if (probe === PROBES[0]) {
        const colo = (() => {
          try {
            return parseTrace(result.text).colo;
          } catch {
            return undefined;
          }
        })();
        const speed = session().trace;
        const speedColo = speed.status === "ready" ? speed.data.colo : undefined;
        log(
          `Latency probes: ${probe.host}${colo ? `, answered in ${colo}` : ""}${speedColo ? `; transfers in ${speedColo}` : ""}.`,
        );
      } else log(`${PROBES[0].host} did not answer; latency probes use ${probe.host}.`, "warn");
      return;
    } catch (error) {
      signal.throwIfAborted();
      if (probe === PROBES.at(-1)) throw error;
    }
  }
}

const MB = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

function summary(direction: Direction, t: Throughput) {
  const rate = t.rate === undefined ? "no rate" : `${t.rate.toFixed(2)} Mbps`;
  const how =
    t.stop === "settled"
      ? `settled after ${(t.ms / 1000).toFixed(1)} s`
      : t.stop === "bytes"
        ? `reached ${MB(RUN.maxBytes)} after ${(t.ms / 1000).toFixed(1)} s`
        : t.stop === "time"
          ? `did not settle in ${RUN.maxMs / 1000} s`
          : "stopped early";
  return `${direction} ${rate} · ${how} · ${MB(t.bytes)}`;
}

/**
 * One direction: transfers back to back until the rate settles or a limit is reached, with latency probed alongside.
 * Each runs on `connections` connections, counted together. Probes started in the ramp-up, or finishing after the
 * transfer, are not loaded samples.
 */
async function throughput(direction: Direction, signal: AbortSignal) {
  const stop = new AbortController();
  const both = AbortSignal.any([signal, stop.signal]);
  const field = direction === "download" ? "downloadLatency" : "uploadLatency";
  const uploading = direction === "upload";
  const started = performance.now();
  let probeFailure: string | undefined;
  // A download's windows are its bytes as they arrive. An upload's progress only counts its data use and limit; its
  // windows come from the requests the server confirmed.
  const counter = meter(uploading ? started : undefined, !uploading);
  const sent: Sent[] = [];
  let reason: Throughput["stop"];
  const end = (why: NonNullable<Throughput["stop"]>) => {
    reason ??= why;
    stop.abort();
  };
  // The rate has settled; stop if latency has too (or can't, because probing failed).
  const settle = () => {
    if (probeFailure !== undefined || latencySettled(session()[field])) end("settled");
  };
  const read = (): Throughput => {
    const t = counter.read(reason);
    if (!uploading) return t;
    const windows = confirmedWindows(sent, started, RUN.connections);
    const bytes = sent.reduce((n, r) => n + r.bytes, 0);
    const until = Math.max(started, ...sent.map((r) => r.end));
    return { ...t, windows, rate: rateOf(windows, bytes, until - started) };
  };
  const show = () => publish({ transfers: { ...session().transfers, [direction]: read() } });
  const onBytes = (bytes: number, now: number) => {
    const { closed, stop: why } = counter.add(bytes, now);
    if (why === "settled") settle();
    else if (why) end(why);
    if (closed && !uploading) show();
  };
  const timer = setTimeout(() => end("time"), RUN.maxMs);
  show();

  const prober = (async () => {
    while (!both.aborted) {
      const at = performance.now();
      try {
        const { elapsed } = await ping(both);
        if (!both.aborted && at - started >= RUN.rampMs)
          publish({ [field]: [...session()[field], elapsed] });
        await delay(RUN.probeGapMs, both);
      } catch (error) {
        if (!both.aborted) probeFailure = failure(error);
        break;
      }
    }
  })();

  const keep = (serverTiming: string) => {
    const tcp = parseServerTiming(serverTiming);
    if (tcp) publish({ tcp });
  };
  const downloads = async () => {
    while (!both.aborted)
      keep(
        await download(fresh(`${SPEED}/__down?bytes=${RUN.downloadRequestBytes}`), both, onBytes),
      );
  };
  const uploads = async (connection: number) => {
    let last: Sent | undefined;
    while (!both.aborted) {
      const bytes = nextUploadBytes(last);
      const start = performance.now();
      keep(await upload(fresh(`${SPEED}/__up`), bytes, both, onBytes));
      last = { connection, start, end: performance.now(), bytes };
      sent.push(last);
      if (settled(confirmedWindows(sent, started, RUN.connections))) settle();
      show();
    }
  };
  try {
    await Promise.all(
      Array.from({ length: RUN.connections }, (_, c) => (uploading ? uploads(c) : downloads())),
    );
  } catch (error) {
    // Our own stop ends a transfer mid-body; that is the plan, not a failure.
    if (signal.aborted || !stop.signal.aborted) throw error;
  } finally {
    clearTimeout(timer);
    stop.abort();
    await prober;
    if (!signal.aborted) {
      show();
      const t = session().transfers[direction];
      if (t) log(summary(direction, t), t.rate === undefined ? "warn" : "ok");
    }
    if (probeFailure)
      publish({
        errors: [
          ...session().errors,
          { what: `Latency under ${direction} load`, why: probeFailure },
        ],
      });
  }
}

async function http3(signal: AbortSignal) {
  const host = "https://cloudflare-dns.com";
  const protocolNow = async () =>
    parseTrace((await request(fresh(`${host}/cdn-cgi/trace`), signal)).text).http;
  const before = await protocolNow();
  log(`Before DoH: cloudflare-dns.com reports ${before ?? "unknown"}.`);
  await request(`${host}/dns-query?name=example.com&type=A`, signal, {
    headers: { accept: "application/dns-json" },
  });
  log("One DoH query sent to the same origin; its Alt-Svc can advertise h3.");
  const after: string[] = [];
  for (let attempt = 0; attempt < 4; attempt++) {
    await delay(250, signal);
    const protocol = await protocolNow();
    if (protocol) after.push(protocol);
    log(`Trace ${attempt + 1}: ${protocol ?? "unknown"}`, protocol === "http/3" ? "ok" : "sys");
    if (protocol === "http/3") break;
  }
  const outcome = h3Outcome(before, after);
  publish({ h3: outcome });
  log(H3_TEXT[outcome], onH3(outcome) ? "ok" : "warn");
}

export async function runConnection(): Promise<void> {
  if (controller || !takeLink("connection")) return;
  const own = new AbortController();
  controller = own;
  publish({ status: "running", ...EMPTY_RUN });
  const stage = async (stage: Stage, work: () => Promise<void>) => {
    own.signal.throwIfAborted();
    publish({ stage });
    log(STAGE_TITLE[stage]);
    try {
      await work();
    } catch (error) {
      own.signal.throwIfAborted();
      const why = failure(error);
      publish({ errors: [...session().errors, { what: STAGE_NAME[stage], why }] });
      log(`${STAGE_TITLE[stage]}: ${why}`, "err");
    }
  };
  try {
    await stage("idle", async () => {
      await chooseProbe(own.signal);
      for (let i = 0; i < RUN.idleSamples; i++) {
        const { elapsed } = await ping(own.signal);
        publish({ idle: [...session().idle, elapsed] });
        await delay(80, own.signal);
      }
    });
    // Neither latency host answered: the transfers and the HTTP/3 check go to Cloudflare too, so they would only fail
    // the same way, one after another. Stop, and say it once.
    if (!session().idle.length) {
      publish({ status: "unreachable", stage: undefined });
      log("Stopped: Cloudflare did not answer, and every other stage needs it.", "warn");
      return;
    }
    await stage("download", () => throughput("download", own.signal));
    await stage("upload", () => throughput("upload", own.signal));
    await stage("h3", () => http3(own.signal));
    publish({ status: "complete", stage: undefined, finishedAt: new Date().toISOString() });
  } catch {
    publish({ status: "cancelled", stage: undefined });
    log("Run cancelled. Completed samples remain available.", "warn");
  } finally {
    if (controller === own) controller = undefined;
    freeLink("connection");
  }
}
