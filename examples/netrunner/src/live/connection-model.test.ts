/** Recorded Cloudflare strings and deterministic statistics: these tests never request the network. */
import {
  agree,
  bufferbloat,
  confirmedWindows,
  latencySettled,
  bufferGrade,
  h3Outcome,
  keyExchange,
  latencyStats,
  mbps,
  median,
  meter,
  nextUploadBytes,
  parseServerTiming,
  parseTrace,
  rateOf,
  RUN,
  settled,
} from "./connection-model";
import { retryTime } from "./http";

const TRACE = `fl=35f625
ip=203.0.113.7
ts=1795388862.303
visit_scheme=https
uag=Mozilla/5.0
colo=DAC
http=http/2
loc=BD
tls=TLSv1.3
sni=plaintext
warp=off
gateway=off
kex=X25519MLKEM768
`;
const SERVER_TIMING =
  'cfSpeedEdge;dur=2, cfSpeedWorker;dur=18, cfL4;desc="?proto=TCP&rtt=5737&min_rtt=4847&rtt_var=2454&sent=4&recv=7&lost=0&retrans=0&sent_bytes=2842&recv_bytes=513&delivery_rate=589230&cwnd=52&unsent_bytes=0&cid=af6dce6c49ff59a8&ts=32&x=0"';

describe("Cloudflare decoding", () => {
  it("reads trace fields without destroying equals signs in values", () => {
    expect(parseTrace(TRACE)).toMatchObject({
      colo: "DAC",
      http: "http/2",
      loc: "BD",
      warp: "off",
      kex: "X25519MLKEM768",
    });
    expect(parseTrace(`${TRACE}extra=a=b\r\n`).extra).toBe("a=b");
    expect(keyExchange("X25519MLKEM768")).toContain("hybrid post-quantum");
    expect(keyExchange("X25519")).toBe("X25519");
  });
  it("rejects HTML and incomplete traces", () => {
    expect(() => parseTrace("<html>unavailable</html>")).toThrow();
    expect(() => parseTrace("ip=203.0.113.7")).toThrow();
  });
  it("converts server microseconds, retaining counters and delivery bytes/s", () => {
    expect(parseServerTiming(SERVER_TIMING)).toEqual({
      rtt: 5.737,
      min_rtt: 4.847,
      rtt_var: 2.454,
      cwnd: 52,
      retrans: 0,
      lost: 0,
      delivery_rate: 589230,
    });
    expect(parseServerTiming('cfL4;desc="?rtt=nope&cwnd=0&lost=-1"')).toEqual({ cwnd: 0 });
    expect(parseServerTiming("cfSpeedWorker;dur=18")).toBeUndefined();
  });
});

describe("measurement mathematics", () => {
  it("uses nearest-rank p90 and consecutive mean absolute difference", () => {
    expect(latencyStats([10, 20, 10, 40])).toEqual({
      median: 15,
      min: 10,
      p90: 40,
      jitter: 50 / 3,
      count: 4,
    });
    expect(latencyStats(Array.from({ length: 20 }, (_, i) => i + 1))?.p90).toBe(18);
    expect(median([50, 1, 3])).toBe(3);
    expect(latencyStats([])).toBeUndefined();
    expect(latencyStats([5])?.jitter).toBe(0);
  });
  it("uses decimal Mbps and rejects a zero measurement interval", () => {
    expect(mbps(1_000_000, 1000)).toBe(8);
    expect(mbps(1_000_000, 0)).toBeUndefined();
  });
  it.each([
    [-2, "A"],
    [4.99, "A"],
    [5, "B"],
    [30, "C"],
    [60, "D"],
    [100, "E"],
    [200, "E"],
    [200.01, "F"],
  ] as const)("grades %s ms as %s", (value, grade) => {
    expect(bufferGrade(value)).toBe(grade);
  });
});

describe("honest HTTP/3 outcomes", () => {
  it("requires an observed trace using HTTP/3", () => {
    expect(h3Outcome("http/2", ["http/2", "http/3"])).toBe("switched");
    expect(h3Outcome("http/3", ["http/3"])).toBe("already");
    expect(h3Outcome("http/2", ["http/2"])).toBe("stayed");
    expect(h3Outcome(undefined, [])).toBe("unobserved");
    expect(h3Outcome("http/1.1", ["http/1.1"])).toBe("unobserved");
  });
  it("decodes both forms of Retry-After", () => {
    expect(retryTime("60", 1000)).toBe(61_000);
    expect(retryTime("Wed, 21 Oct 2015 07:28:00 GMT")).toBe(Date.parse("2015-10-21T07:28:00Z"));
    expect(retryTime("unknown")).toBeUndefined();
  });
});

describe("bufferbloat", () => {
  const idle = Array.from({ length: 10 }, () => 20);
  it("grades the worse direction once every series has enough samples", () => {
    const b = bufferbloat(idle, [60, 60, 60], [30, 30, 30]);
    expect(b.down.added).toBe(40);
    expect(b.up.added).toBe(10);
    expect(b.worst).toBe(40);
  });
  it("does not grade on too few samples", () => {
    const b = bufferbloat(idle.slice(0, 9), [60, 60, 60], [30, 30, 30]);
    expect(b.down.added).toBeUndefined();
    expect(b.worst).toBeUndefined();
    expect(bufferbloat(idle, [60, 60], [30, 30, 30]).worst).toBeUndefined();
  });
});

describe("metering a transfer", () => {
  /** Feeds `mbps(t)` in 50 ms chunks until the meter says stop or `untilMs` passes; returns when and why it stopped. */
  function feed(rate: (ms: number) => number, untilMs = RUN.maxMs, start?: number) {
    const m = meter(start);
    for (let now = 0; now <= untilMs; now += 50) {
      const { stop } = m.add((rate(now) * 1e6) / 8 / 20, now);
      if (stop) return { at: now, ...m.read(stop) };
    }
    return { at: untilMs, ...m.read() };
  }

  it("counts half-second windows from the first byte", () => {
    const m = meter();
    expect(m.add(1000, 100).closed).toBe(false);
    expect(m.add(1000, 550).closed).toBe(false);
    // 1 s after the first byte: two windows have closed, the second empty.
    expect(m.add(1000, 1100).closed).toBe(true);
    expect(m.read().windows).toEqual([mbps(2000, RUN.windowMs), 0]);
    expect(m.read().bytes).toBe(3000);
  });
  it("settles once the windows after the ramp-up agree, and not sooner", () => {
    const steady = feed(() => 100);
    expect(steady.stop).toBe("settled");
    expect(steady.at).toBe(RUN.rampMs + RUN.settleWindows * RUN.windowMs);
    expect(steady.rate).toBeCloseTo(100);
    // Slow start: a rate that is still doubling never settles while it doubles.
    const ramping = feed((ms) => Math.min(100, 2 ** (ms / 250)));
    expect(ramping.stop).toBe("settled");
    expect(ramping.rate).toBeCloseTo(100);
  });
  it("leaves the ramp-up out of the rate", () => {
    expect(rateOf([5, 40, 100, 100, 100], 0, 0)).toBe(100);
    expect(rateOf([5, 40], 0, 0)).toBe(22.5);
    expect(rateOf([], 1_000_000, 1000)).toBe(8);
  });
  it("needs every window within the band", () => {
    expect(settled([1, 1, 100, 100, 100, 100])).toBe(true);
    expect(settled([1, 1, 100, 100, 100])).toBe(false);
    expect(settled([1, 1, 100, 100, 100, 115])).toBe(false);
    expect(settled([1, 1, 0, 0, 0, 0])).toBe(false);
  });
  it("doesn't take a rate still creeping up for a plateau", () => {
    expect(agree([100, 101, 99, 100])).toBe(true);
    expect(agree([33, 34, 35, 36])).toBe(false);
    expect(agree([])).toBe(false);
  });
  it("waits for latency under load to stop rising", () => {
    const flat = Array.from({ length: 10 }, () => 40);
    expect(latencySettled(flat)).toBe(true);
    expect(latencySettled(flat.slice(1))).toBe(false);
    // A queue still filling: 30 ms more in the last five than the five before.
    expect(latencySettled([40, 45, 50, 55, 60, 70, 75, 80, 85, 90])).toBe(false);
    // Within 5 ms, or 10% of a large delay.
    expect(latencySettled([20, 20, 20, 20, 20, 24, 24, 24, 24, 24])).toBe(true);
    expect(latencySettled([250, 250, 250, 250, 250, 270, 270, 270, 270, 270])).toBe(true);
  });
  it("stops at the data limit", () => {
    const fast = feed(() => 5000);
    expect(fast.stop).toBe("bytes");
    expect(fast.bytes).toBeGreaterThanOrEqual(RUN.maxBytes);
  });
  it("counts an upload from when it was sent", () => {
    const m = meter(0);
    m.add(1000, 600);
    expect(m.read().windows).toEqual([0]);
    expect(m.read().ms).toBe(600);
  });
});

describe("rating an upload by what the server confirmed", () => {
  const at = (connection: number, start: number, ms: number, mb: number) => ({
    connection,
    start,
    end: start + ms,
    bytes: mb * 1e6,
  });
  it("spreads each request over its time and sums the connections", () => {
    // Two connections, each 1 MB per second (8 Mbps): 16 Mbps together.
    const sent = [at(0, 0, 1000, 1), at(1, 0, 1000, 1), at(0, 1000, 1000, 1), at(1, 1000, 1000, 1)];
    expect(confirmedWindows(sent, 0, 2)).toEqual([16, 16, 16, 16]);
  });
  it("stops where every connection has confirmed", () => {
    const sent = [at(0, 0, 2000, 2), at(1, 0, 1000, 1)];
    expect(confirmedWindows(sent, 0, 2)).toEqual([16, 16]);
    expect(confirmedWindows([at(0, 0, 1000, 1)], 0, 2)).toEqual([]);
  });
  it("counts a gap between a connection's requests as nothing sent", () => {
    const sent = [at(0, 0, 500, 1), at(0, 1000, 500, 1)];
    expect(confirmedWindows(sent, 0, 1)).toEqual([16, 0, 16]);
  });
  it("sizes the next request to about four seconds at the last one's rate", () => {
    expect(nextUploadBytes(undefined)).toBe(RUN.uploadFirstBytes);
    expect(nextUploadBytes(at(0, 0, 400, 1))).toBe(10e6); // 20 Mbps: 10 MB in four seconds
    expect(nextUploadBytes(at(0, 0, 1000, 0.1))).toBe(RUN.uploadFirstBytes);
    expect(nextUploadBytes(at(0, 0, 10, 10))).toBe(RUN.uploadLargestBytes);
  });
});
