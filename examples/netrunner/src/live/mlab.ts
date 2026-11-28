/**
 * The M-Lab comparison: the same kind of measurement against M-Lab's servers in places the person picks, to show how
 * distance changes speed. It runs only after the person has agreed (the pane asks first), because M-Lab publishes every
 * test, with the IP address it came from. It lives for the session in `mlabStore`.
 *
 * Each place: ask M-Lab's locate service for a server, then download and upload over ndt7 (one WebSocket each), each
 * until its rate settles or it reaches a limit (MLAB), counted from the server's own TCP figures (`measure`).
 */
import { createStore } from "#src/store.ts";
import { rateOf, settled, type Throughput } from "./connection-model";
import {
  locateUrl,
  MLAB,
  nextMessage,
  parseLocate,
  parseMeasurement,
  PLACES,
  serverWindows,
  type Place,
  type Server,
} from "./mlab-model";
import { failure, HttpError, request, socket } from "./http";
import { freeLink, takeLink } from "./link";

export type MlabDirection = "download" | "upload";

export interface PlaceResult {
  /** The place's id, which keys its row. */
  id: string;
  place: Place;
  server?: Server;
  /** The lowest round trip the server saw, in ms. */
  rtt?: number;
  download?: Throughput;
  upload?: Throughput;
  error?: string;
}

export interface MlabSession {
  status: "idle" | "running" | "complete" | "cancelled";
  /** The place and direction running now. */
  current?: { place: string; direction?: MlabDirection };
  results: PlaceResult[];
}

export const mlabStore = createStore<MlabSession>({ status: "idle", results: [] });

const session = () => mlabStore.get();
const publish = (patch: Partial<MlabSession>) => mlabStore.update((s) => ({ ...s, ...patch }));

function update(id: string, patch: Partial<PlaceResult>) {
  publish({
    results: session().results.map((r) => (r.id === id ? { ...r, ...patch } : r)),
  });
}

let controller: AbortController | undefined;

export function cancelMlab() {
  controller?.abort();
}

/** One ndt7 test: opens the socket and runs `drive` on it until it closes, failing on an error or `signal`. */
function test(
  url: string,
  signal: AbortSignal,
  drive: (ws: WebSocket, stop: () => void) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const ws = socket(url, MLAB.protocol);
    ws.binaryType = "arraybuffer";
    let opened = false;
    const stop = () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)
        ws.close(1000);
    };
    const abort = () => {
      stop();
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    ws.onopen = () => {
      opened = true;
      drive(ws, stop);
    };
    ws.onerror = () => {
      signal.removeEventListener("abort", abort);
      reject(
        new TypeError(
          opened ? "The test connection dropped." : "Could not open the test connection.",
        ),
      );
    };
    ws.onclose = () => {
      signal.removeEventListener("abort", abort);
      resolve();
    };
  });
}

/**
 * One direction at one place. Both directions are counted by the server's kernel: bytes the browser acknowledged (a
 * download) or the server received (an upload), every quarter second. Not by the browser, which sees a download only
 * in whole WebSocket messages (up to 16 MiB each at speed) and counts an upload as it enters its own queue.
 */
async function measure(id: string, url: string, direction: MlabDirection, signal: AbortSignal) {
  const samples: { ms: number; bytes: number }[] = [];
  let reason: Throughput["stop"];
  const read = (stop?: Throughput["stop"]): Throughput => {
    const windows = serverWindows(samples);
    const last = samples.at(-1);
    return {
      windows,
      bytes: last?.bytes ?? 0,
      ms: last?.ms ?? 0,
      rate: rateOf(windows, last?.bytes ?? 0, last?.ms ?? 0),
      stop,
    };
  };
  await test(url, signal, (ws, stop) => {
    let done = false;
    const end = (why: NonNullable<Throughput["stop"]>) => {
      reason ??= why;
      done = true;
      stop();
    };
    const timer = setTimeout(() => end("time"), MLAB.maxMs);
    ws.addEventListener("close", () => {
      done = true;
      clearTimeout(timer);
    });
    ws.onmessage = (event: MessageEvent<ArrayBuffer | string>) => {
      // A download's data: the server's counts, not these, are the measurement.
      if (typeof event.data !== "string") return;
      const m = parseMeasurement(event.data);
      // The server sends during a download, so its kernel's round trip is a real one then.
      if (direction === "download" && m?.minRtt !== undefined) update(id, { rtt: m.minRtt });
      const bytes = direction === "download" ? m?.bytesAcked : m?.bytesReceived;
      if (m?.ms === undefined || bytes === undefined) return;
      const before = serverWindows(samples).length;
      samples.push({ ms: m.ms, bytes });
      const windows = serverWindows(samples);
      if (windows.length > before) update(id, { [direction]: read() });
      if (settled(windows)) end("settled");
      else if (bytes >= MLAB.maxBytes) end("bytes");
    };
    if (direction === "upload") {
      let message = new Uint8Array(MLAB.firstMessage);
      let sent = 0;
      // Keep the browser's queue topped up, so the link never waits on it.
      const pump = () => {
        if (done) return;
        while (ws.bufferedAmount < MLAB.queueBytes && sent < MLAB.maxBytes) {
          ws.send(message);
          sent += message.byteLength;
          const next = nextMessage(message.byteLength, sent);
          if (next !== message.byteLength) message = new Uint8Array(next);
        }
        setTimeout(pump, 10);
      };
      pump();
    }
  });
  update(id, { [direction]: read(reason ?? "time") });
}

/** Tests `ids` (from PLACES) one after another; a place that fails is noted and the run moves on. */
export async function runMlab(ids: readonly string[]): Promise<void> {
  if (controller || !takeLink("mlab")) return;
  const own = new AbortController();
  controller = own;
  const places = PLACES.filter((p) => ids.includes(p.id));
  publish({
    status: "running",
    current: undefined,
    results: places.map((place) => ({ id: place.id, place })),
  });
  try {
    for (const place of places) {
      own.signal.throwIfAborted();
      publish({ current: { place: place.id } });
      try {
        const server = parseLocate((await request(locateUrl(place), own.signal)).text);
        update(place.id, { server });
        for (const direction of ["download", "upload"] as const) {
          publish({ current: { place: place.id, direction } });
          await measure(place.id, server[direction], direction, own.signal);
        }
      } catch (error) {
        own.signal.throwIfAborted();
        update(place.id, {
          error:
            error instanceof HttpError && error.status === 429
              ? "M-Lab is limiting requests from this network; try again in a few minutes."
              : failure(error),
        });
      }
    }
    publish({ status: "complete", current: undefined });
  } catch {
    publish({ status: "cancelled", current: undefined });
  } finally {
    if (controller === own) controller = undefined;
    freeLink("mlab");
  }
}
