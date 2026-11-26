/**
 * The M-Lab run with a fixture server: places in order, download counted as it arrives, upload from the server's
 * counts, a place that fails noted while the rest go on, and cancelling.
 */
import { vi } from "vitest";
import { delay, HttpError, request, socket } from "./http";
import { cancelMlab, mlabStore, runMlab } from "./mlab";
import { MLAB } from "./mlab-model";

vi.mock("./http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./http")>();
  return { ...actual, request: vi.fn(), socket: vi.fn() };
});

const locate = (city: string) => ({
  text: JSON.stringify({
    results: [
      {
        machine: `mlab1-${city}`,
        location: { city, country: "XX" },
        urls: {
          "wss:///ndt/v7/download": `wss://${city}/ndt/v7/download`,
          "wss:///ndt/v7/upload": `wss://${city}/ndt/v7/upload`,
        },
      },
    ],
  }),
  elapsed: 10,
  bytes: 0,
  serverTiming: "",
  ttfb: undefined,
  transfer: undefined,
  protocol: undefined,
});

/** An ndt7 server on a link of `down`/`up` Mbps with a `rtt` ms round trip. */
class FixtureSocket {
  binaryType = "blob";
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: ArrayBuffer | string }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  private closers: (() => void)[] = [];
  private sent = 0;
  private received = 0;
  private acked = 0;
  private started = 0;
  constructor(
    readonly url: string,
    private down = 80,
    private up = 20,
    private rtt = 40,
  ) {
    setTimeout(() => this.open(), 5);
  }
  get bufferedAmount() {
    return this.sent - this.received;
  }
  addEventListener(type: string, fn: () => void) {
    if (type === "close") this.closers.push(fn);
  }
  send(data: Uint8Array) {
    this.sent += data.byteLength;
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    setTimeout(() => {
      this.onclose?.();
      for (const fn of this.closers) fn();
    }, 1);
  }
  private open() {
    this.readyState = 1;
    this.started = performance.now();
    this.onopen?.();
    const download = this.url.includes("download");
    const tick = async () => {
      for (let n = 1; this.readyState === 1; n++) {
        await delay(50, AbortSignal.timeout(60_000));
        if (this.readyState !== 1) return;
        const ms = performance.now() - this.started;
        if (download) {
          this.acked += (this.down * 1e6) / 8 / 20;
          this.onmessage?.({ data: new ArrayBuffer(1024) });
        } else this.received = Math.min(this.sent, (this.up * 1e6 * ms) / 8 / 1000);
        if (n % 5 === 0)
          this.onmessage?.({
            data: JSON.stringify({
              TCPInfo: {
                ElapsedTime: ms * 1000,
                MinRTT: this.rtt * 1000,
                BytesAcked: this.acked,
                BytesReceived: this.received,
              },
            }),
          });
      }
    };
    void tick();
  }
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"],
  });
  vi.stubGlobal("WebSocket", Object.assign(FixtureSocket, { OPEN: 1, CONNECTING: 0 }));
  vi.mocked(socket).mockImplementation((url) => new FixtureSocket(url) as unknown as WebSocket);
  vi.mocked(request).mockImplementation(async (url) => {
    const country = new URL(url).searchParams.get("country");
    return locate(country ?? "nearby");
  });
});
afterEach(() => {
  cancelMlab();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function finish(run: Promise<void>) {
  await vi.runAllTimersAsync();
  await run;
  return mlabStore.get();
}

it("tests each place in order: its server, round trip, and both directions", async () => {
  const result = await finish(runMlab(["DE", "nearest"]));
  expect(result.status).toBe("complete");
  // In the order of PLACES, not of the request.
  expect(result.results.map((r) => r.server?.city)).toEqual(["nearby", "DE"]);
  for (const r of result.results) {
    expect(r.error).toBeUndefined();
    expect(r.rtt).toBe(40);
    expect(r.download?.rate).toBeCloseTo(80, 0);
    expect(r.upload?.rate).toBeCloseTo(20, 0);
    expect(r.download?.stop).toBe("settled");
    expect(r.upload?.stop).toBe("settled");
  }
});

it("stops a direction at the data limit", async () => {
  vi.mocked(socket).mockImplementation(
    (url) => new FixtureSocket(url, 2000, 2000) as unknown as WebSocket,
  );
  const result = await finish(runMlab(["nearest"]));
  const r = result.results[0];
  expect(r?.download?.stop).toBe("bytes");
  // Measurements come every quarter second, so it stops within one of the limit.
  expect(r?.download?.bytes).toBeLessThan(MLAB.maxBytes + 2000e6 / 8 / 4);
  expect(r?.upload?.stop).toBe("bytes");
});

it("notes a place M-Lab won't serve and goes on to the next", async () => {
  vi.mocked(request).mockImplementation(async (url) => {
    const country = new URL(url).searchParams.get("country");
    if (country === "SG") throw new HttpError(429, undefined, "HTTP 429");
    return locate(country ?? "nearby");
  });
  const result = await finish(runMlab(["SG", "DE"]));
  expect(result.status).toBe("complete");
  expect(result.results[0]?.error).toContain("limiting requests");
  expect(result.results[1]?.download?.rate).toBeCloseTo(80, 0);
});

it("cancels, keeping the places that finished", async () => {
  const run = runMlab(["nearest", "DE"]);
  await vi.advanceTimersByTimeAsync(500);
  cancelMlab();
  const result = await finish(run);
  expect(result.status).toBe("cancelled");
  expect(result.results[1]?.download).toBeUndefined();
});
