/**
 * Run orchestration with a fixture transport: one run at a time, transfers that stop when they settle or at the time
 * limit, latency probed on its own host (with a fallback), cancellation and partial failure.
 */
import { vi } from "vitest";
import { RUN } from "./connection-model";
import { delay, download, request, upload } from "./http";
import { cancelConnection, connectionStore, PROBES, runConnection } from "./connection";

const getConnection = () => connectionStore.get();

vi.mock("./http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./http")>();
  return { ...actual, request: vi.fn(), download: vi.fn(), upload: vi.fn() };
});

const response = (text = "", elapsed = 10) => ({
  text,
  elapsed,
  bytes: 0,
  serverTiming: 'cfL4;desc="?rtt=4919&cwnd=55"',
  ttfb: 5,
  transfer: elapsed - 5,
  protocol: "http/1.1",
});

/** Bytes per 50 ms tick at a rate in Mbps. */
const perTick = (mbps: number) => (mbps * 1e6) / 8 / 20;

/** A downlink at `rate(tick)` Mbps, shared by the downloads in flight, every 50 ms until they are stopped. */
function steadyDownload(rate: (tick: number) => number) {
  let active = 0;
  return async (_url: string, signal: AbortSignal, onBytes: (n: number, now: number) => void) => {
    active++;
    try {
      for (let tick = 0; ; tick++) {
        await delay(50, signal);
        onBytes(perTick(rate(tick)) / active, performance.now());
      }
    } finally {
      active--;
    }
  };
}

let dnsTraces = 0;
beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"],
  });
  dnsTraces = 0;
  vi.mocked(request).mockImplementation(async (url, signal) => {
    await delay(10, signal);
    // Only cloudflare-dns.com's trace answers the HTTP/3 experiment; it flips after the DoH query.
    if (url.includes("cloudflare-dns.com/cdn-cgi/trace"))
      return response(`ip=203.0.113.7\nhttp=${dnsTraces++ ? "http/3" : "http/2"}\n`);
    if (url.includes("cdn-cgi/trace")) return response("ip=203.0.113.7\nhttp=http/2\ncolo=DAC\n");
    if (url.includes("dns-query")) return response('{"Status":0}');
    return response();
  });
  vi.mocked(download).mockImplementation(steadyDownload(() => 100));
  // One 24 Mbps uplink, shared by the uploads in flight.
  let uploading = 0;
  vi.mocked(upload).mockImplementation(async (_url, bytes, signal, onBytes) => {
    uploading++;
    try {
      for (let sent = 0; sent < bytes;) {
        await delay(50, signal);
        const n = Math.min(perTick(24) / uploading, bytes - sent);
        sent += n;
        onBytes(n, performance.now());
      }
      return "";
    } finally {
      uploading--;
    }
  });
});
afterEach(() => {
  cancelConnection();
  vi.useRealTimers();
  vi.clearAllMocks();
});

/**
 * The fixture's 24 Mbps uplink, less a little: each request in it loses part of a 50 ms tick that a real link would
 * give the other connection.
 */
function expectUplink(rate: number | undefined) {
  expect(rate).toBeGreaterThan(24 * 0.94);
  expect(rate).toBeLessThanOrEqual(24);
}

async function finish(run: Promise<void>) {
  await vi.runAllTimersAsync();
  await run;
  return getConnection();
}

it("runs one job: 20 idle samples, each direction until it settles, loaded latency, an observed H3 flip", async () => {
  const first = runConnection();
  await runConnection();
  const result = await finish(first);
  expect(result.status).toBe("complete");
  expect(result.errors).toEqual([]);
  expect(result.probe).toBe(PROBES[0]);
  expect(result.idle).toHaveLength(20);
  expect(result.transfers.download).toMatchObject({ stop: "settled" });
  expect(result.transfers.download?.rate).toBeCloseTo(100);
  expect(result.transfers.upload).toMatchObject({ stop: "settled" });
  expectUplink(result.transfers.upload?.rate);
  // The earliest a direction can settle: the ramp-up, then the windows that must agree.
  expect(result.transfers.download?.ms).toBeLessThan(
    RUN.rampMs + RUN.settleWindows * RUN.windowMs + 100,
  );
  expect(result.downloadLatency.length).toBeGreaterThanOrEqual(5);
  expect(result.uploadLatency.length).toBeGreaterThanOrEqual(5);
  expect(result.h3).toBe("switched");
  expect(vi.mocked(request).mock.calls.filter(([url]) => url.includes("dns-query"))).toHaveLength(
    1,
  );
});

it("stops a direction that never settles at the time limit and reports its median", async () => {
  vi.mocked(download).mockImplementation(steadyDownload((tick) => (tick % 20 < 10 ? 100 : 50)));
  const result = await finish(runConnection());
  const down = result.transfers.download;
  expect(down?.stop).toBe("time");
  expect(down?.ms).toBeGreaterThan(RUN.maxMs - RUN.windowMs);
  expect(down?.ms).toBeLessThanOrEqual(RUN.maxMs);
  expect(down?.rate).toBeGreaterThanOrEqual(50);
  expect(down?.rate).toBeLessThanOrEqual(100);
});

it("probes the speed host when the probe host doesn't answer", async () => {
  const transport = vi.mocked(request).getMockImplementation();
  vi.mocked(request).mockImplementation((url, ...rest) => {
    if (url.includes(PROBES[0].host)) return Promise.reject(new TypeError("blocked"));
    if (!transport) throw new Error("Missing fixture transport");
    return transport(url, ...rest);
  });
  const result = await finish(runConnection());
  expect(result.probe).toBe(PROBES[1]);
  expect(result.idle).toHaveLength(20);
  expect(result.errors).toEqual([]);
  expect(
    result.log.some((line) => line.kind === "warn" && line.text.includes(PROBES[0].host)),
  ).toBe(true);
});

it("cancels in flight and retains what was measured", async () => {
  const run = runConnection();
  // Into the download: past the idle samples and about two seconds of transfer.
  await vi.advanceTimersByTimeAsync(RUN.idleSamples * 100 + 2_000);
  expect(getConnection().stage).toBe("download");
  cancelConnection();
  const result = await finish(run);
  expect(result.status).toBe("cancelled");
  expect(result.idle).toHaveLength(20);
  expect(result.transfers.download?.windows.length).toBeGreaterThan(0);
  expect(result.transfers.download?.stop).toBeUndefined();
  expect(result.transfers.upload).toBeUndefined();
  const calls = vi.mocked(request).mock.calls.length;
  await vi.advanceTimersByTimeAsync(30_000);
  expect(vi.mocked(request).mock.calls).toHaveLength(calls);
});

it("keeps upload and HTTP/3 independent when download fails", async () => {
  vi.mocked(download).mockRejectedValue(new TypeError("offline"));
  const result = await finish(runConnection());
  expect(result.errors[0]?.what).toBe("Download");
  expect(result.transfers.download?.rate).toBeUndefined();
  expectUplink(result.transfers.upload?.rate);
  expect(result.h3).toBe("switched");
});

it("stops after the idle stage when Cloudflare can't be reached, and says so once", async () => {
  vi.mocked(request).mockRejectedValue(new TypeError("Failed to fetch"));
  const result = await finish(runConnection());
  expect(result.status).toBe("unreachable");
  expect(result.errors).toEqual([
    { what: "Idle latency", why: expect.stringContaining("could not reach") },
  ]);
  expect(download).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(result.transfers).toEqual({});
});
