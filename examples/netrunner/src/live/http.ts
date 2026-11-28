/** Bounded, uncached browser requests and Resource Timing; a timeout covers the body too. */
export const SPEED = "https://speed.cloudflare.com";
let serial = 0;

export function fresh(url: string): string {
  const target = new URL(url);
  target.searchParams.set("hs", `${Date.now()}-${serial++}`);
  return target.href;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public retryAt: number | undefined,
    message: string,
  ) {
    super(message);
  }
}

export function retryTime(raw: string | null, now = Date.now()): number | undefined {
  if (!raw) return undefined;
  const seconds = Number(raw);
  const date = Number.isFinite(seconds) ? now + Math.max(0, seconds) * 1000 : Date.parse(raw);
  return Number.isFinite(date) ? date : undefined;
}

export async function request(
  url: string,
  signal: AbortSignal,
  options: RequestInit = {},
  asText = true,
  timeoutMs = 15_000,
) {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  const started = performance.now();
  let observed: PerformanceResourceTiming | undefined;
  // Vite's module graph can fill the shared resource buffer before a test starts. An observer still receives
  // new entries, without clearing timings owned by other panes or changing the global buffer limit.
  const observer =
    typeof PerformanceObserver === "undefined"
      ? undefined
      : new PerformanceObserver((entries) => {
          observed =
            (entries.getEntries().find((entry) => entry.name === url) as
              | PerformanceResourceTiming
              | undefined) ?? observed;
        });
  observer?.observe({ type: "resource" });
  try {
    const response = await fetch(url, {
      ...options,
      cache: "no-store",
      credentials: "omit",
      signal: bounded,
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError(
        response.status,
        retryTime(response.headers.get("retry-after")),
        `HTTP ${response.status} from ${new URL(url).hostname}`,
      );
    }
    const text = asText ? await response.text() : "";
    const bytes = asText ? 0 : (await response.arrayBuffer()).byteLength;
    const elapsed = performance.now() - started;
    // Resource completion is delivered after the response body's promise settles.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const timing =
      observed ??
      (performance.getEntriesByName(url, "resource").at(-1) as
        | PerformanceResourceTiming
        | undefined);
    // responseStart is hidden (zero) without Timing-Allow-Origin. Zero connection phases can mean reuse.
    const visible = timing && timing.responseStart > 0 && timing.requestStart > 0;
    const serverTiming =
      response.headers.get("server-timing") ??
      timing?.serverTiming?.map((entry) => `${entry.name};desc="${entry.description}"`).join(",") ??
      "";
    return {
      text,
      bytes,
      elapsed,
      serverTiming,
      ttfb: visible ? timing.responseStart - timing.requestStart : undefined,
      transfer: visible ? timing.responseEnd - timing.responseStart : undefined,
      protocol: visible ? timing.nextHopProtocol : undefined,
    };
  } finally {
    observer?.disconnect();
  }
}

/** Which way a transfer runs: the connection measures both, and so does M-Lab. */
export type Direction = "download" | "upload";

/** Bytes counted at a time (ms, `performance.now()`). */
export type OnBytes = (bytes: number, now: number) => void;

/**
 * Streams a download, counting each chunk as it arrives, until the body ends or `signal` aborts (which rejects).
 * Returns the response's Server-Timing.
 */
export async function download(
  url: string,
  signal: AbortSignal,
  onBytes: OnBytes,
): Promise<string> {
  const response = await fetch(url, { cache: "no-store", credentials: "omit", signal });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new HttpError(
      response.status,
      retryTime(response.headers.get("retry-after")),
      `HTTP ${response.status} from ${new URL(url).hostname}`,
    );
  }
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onBytes(value.byteLength, performance.now());
  }
  return response.headers.get("server-timing") ?? "";
}

/** The upload body's building block: a Blob made of one repeated chunk is cheap to build at any size. */
const ZEROS = 1_000_000;
let zeros: Uint8Array<ArrayBuffer> | undefined;

/**
 * Uploads `bytes` (a multiple of 1 MB), counting progress as the browser reports it, until it completes or `signal`
 * aborts (which rejects). Returns the response's Server-Timing.
 *
 * XHR with a Blob body, because Chrome sends an ArrayBuffer body at about 220 Mbps whatever the link, and a fetch can't
 * report upload progress. A streamed fetch body would do both, but needs HTTP/2, and speed.cloudflare.com offers only
 * HTTP/1.1. (Measured in testbed/.)
 */
export function upload(
  url: string,
  bytes: number,
  signal: AbortSignal,
  onBytes: OnBytes,
): Promise<string> {
  zeros ??= new Uint8Array(ZEROS);
  const chunk = zeros;
  const body = new Blob(Array.from({ length: Math.ceil(bytes / ZEROS) }, () => chunk));
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    let sent = 0;
    const count = (loaded: number) => {
      if (loaded > sent) onBytes(loaded - sent, performance.now());
      sent = Math.max(sent, loaded);
    };
    const abort = () => xhr.abort();
    const done = () => signal.removeEventListener("abort", abort);
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => count(event.loaded);
    xhr.onload = () => {
      done();
      count(body.size);
      if (xhr.status >= 200 && xhr.status < 300)
        resolve(xhr.getResponseHeader("server-timing") ?? "");
      else
        reject(
          new HttpError(
            xhr.status,
            retryTime(xhr.getResponseHeader("retry-after")),
            `HTTP ${xhr.status} from ${new URL(url).hostname}`,
          ),
        );
    };
    xhr.onerror = () => {
      done();
      reject(new TypeError("Upload failed"));
    };
    xhr.onabort = () => {
      done();
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    xhr.send(body);
  });
}

/** A WebSocket with a subprotocol: its own function, so tests can put a fixture in its place. */
export function socket(url: string, protocol: string): WebSocket {
  return new WebSocket(url, protocol);
}

/** Something a run couldn't do (`what`), and why, in `failure()`'s words. */
export interface Failure {
  what: string;
  why: string;
}

const AND = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * Failures grouped by why, in the order first seen: what failed for the same reason is named together, so a cut
 * connection is said once, not once for every stage that needed it.
 */
export function byCause(failures: readonly Failure[]): { why: string; what: string }[] {
  const whats = new Map<string, string[]>();
  for (const f of failures) whats.set(f.why, [...(whats.get(f.why) ?? []), f.what]);
  return [...whats].map(([why, what]) => ({ why, what: AND.format([...new Set(what)]) }));
}

export function failure(error: unknown): string {
  if (error instanceof DOMException && error.name === "TimeoutError")
    return "The request timed out. Check connectivity and retry.";
  if (error instanceof TypeError)
    return "The browser could not reach the source (offline, CORS, or a network filter). Check connectivity and retry.";
  return error instanceof Error
    ? error.message
    : "The request failed. Retry when the source is reachable.";
}

export function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}
