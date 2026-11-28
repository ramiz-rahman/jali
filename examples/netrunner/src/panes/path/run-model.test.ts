/** The route trace's layout: gates, wire, stretch, tags and the sweep's timing. */
import { describe, expect, it } from "vitest";
import { analysePath } from "#src/scans/path-analysis.ts";
import { parseMtr, parseTraceroute } from "#src/scans/path.ts";
import { MTR_REAL_LOSS, TRACEROUTE_LINUX } from "#src/scans/fixtures.ts";
import { SAMPLE_PATH } from "#src/scans/samples.ts";
import { runLayout, sweepSeconds, trendHops, zoneOf } from "./run-model";

const analysed = (text: string, parse = parseTraceroute) => {
  const r = parse(text);
  if (!r.ok) throw new Error(r.error);
  return analysePath(r.scan);
};

describe("runLayout on the sample trace", () => {
  const s = analysed(SAMPLE_PATH);
  const steps = runLayout(s.rows, s.realLossFrom);

  it("opens a gate where each stretch of the path begins, and none for the destination", () => {
    expect(steps.map((x) => x.gate)).toEqual([
      "home",
      "carrier",
      undefined,
      "internet",
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("names each hop's kind", () => {
    expect(steps.map((x) => x.kind)).toEqual([
      "gateway",
      "cgnat",
      "silent",
      "artefact",
      "hop",
      "hop",
      "hop",
      "destination",
    ]);
  });

  it("draws the wire through a silent hop as unmeasured, and the real jump as a jump", () => {
    expect(steps[2]?.wireIn).toBe("gap");
    expect(steps[1]?.wireOut).toBe("gap");
    expect(steps[5]?.wireIn).toBe("jump");
    expect(steps[7]?.wireOut).toBeUndefined();
  });

  it("gives the long link its length, its size and the fibre it could be", () => {
    const j = steps[5];
    expect(j?.jump).toEqual({ ms: 36, km: 3600 });
    expect(j?.stretch).toBeGreaterThanOrEqual(64);
    expect(steps[0]?.stretch).toBe(0);
    expect(steps[6]?.stretch).toBe(0);
  });

  it("gives hops off the trend line no stretch and no added latency", () => {
    expect(steps[2]?.added).toBeUndefined();
    expect(steps[3]?.added).toBeUndefined();
    expect(steps[3]?.stretch).toBe(0);
  });

  it("says what each hop is in a word or two", () => {
    expect(steps[0]?.tags.map((t) => t.text)).toEqual(["Your router"]);
    expect(steps[2]?.tags.map((t) => t.text)).toEqual(["No reply, still forwards"]);
    expect(steps[3]?.tags.map((t) => t.text)).toEqual(["Slow to answer, not the path"]);
    expect(steps[4]?.tags.map((t) => t.text)).toEqual(["1 of 3 unanswered"]);
    expect(steps[7]?.tags.map((t) => t.text)).toEqual(["Destination"]);
  });

  it("sweeps in order, reaching the last hop at the end and spending longest on the long link", () => {
    const at = steps.map((x) => x.at);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(at[7]).toBeCloseTo(1);
    const gaps = at.map((v, i) => v - (at[i - 1] ?? 0));
    expect(Math.max(...gaps)).toBe(gaps[5]);
  });
});

describe("runLayout elsewhere", () => {
  it("marks loss that carries to the end as real loss", () => {
    const s = analysed(MTR_REAL_LOSS, parseMtr);
    const steps = runLayout(s.rows, s.realLossFrom);
    expect(steps.map((x) => x.wireIn)).toEqual(["line", "loss", "loss"]);
    expect(steps[1]?.tags.map((t) => t.text)).toContain("10% lost, real loss");
  });

  it("says when a probe came back with an ICMP error, and that nothing after it answered", () => {
    const s = analysed(TRACEROUTE_LINUX);
    const steps = runLayout(s.rows, s.realLossFrom);
    expect(steps[2]?.tags.map((t) => t.text)).toContain("Host unreachable");
    expect(steps[3]?.tags.map((t) => t.text)).toEqual(["No reply"]);
  });

  it("is empty for no hops", () => {
    expect(runLayout([])).toEqual([]);
  });
});

describe("sweepSeconds", () => {
  it("is never a wait", () => {
    expect(sweepSeconds(1)).toBe(2.4);
    expect(sweepSeconds(8)).toBeCloseTo(2.56);
    expect(sweepSeconds(40)).toBe(4.2);
  });
});

describe("the path's zones and latency line", () => {
  it("names each answering hop's zone, and leaves a silent hop's unknown", () => {
    const { rows } = analysed(SAMPLE_PATH);
    expect(rows.map(zoneOf)).toEqual([
      "home",
      "carrier",
      undefined,
      "internet",
      "internet",
      "internet",
      "internet",
      "destination",
    ]);
  });

  it("runs the line through answering hops, leaving out silent ones and slow-to-answer spikes", () => {
    const { rows } = analysed(SAMPLE_PATH);
    // Hop 3 is * * *; hop 4 (31 ms, then 12 ms at hop 5) is a router slow to answer.
    expect(trendHops(rows).map((i) => rows[i]?.hop.n)).toEqual([1, 2, 5, 6, 7, 8]);
  });
});
