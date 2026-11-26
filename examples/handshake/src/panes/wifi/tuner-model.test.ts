/** The channel tuner's model: the band's axis, the stops, and who a block collides with. */
import { describe, expect, it } from "vitest";
import { analyseWifi, blocks, scoreBlock } from "#src/scans/channels.ts";
import { parseScan } from "#src/scans/detect.ts";
import { SAMPLE_WIFI } from "#src/scans/samples.ts";
import type { WifiNetwork } from "#src/scans/types.ts";
import { bandAxis, blockCaveat, hitsIn, stopNear, stopOf, tunerStops } from "./tuner-model";

const sample = (): WifiNetwork[] => {
  const r = parseScan(SAMPLE_WIFI);
  if (!r.ok || r.scan.kind !== "wifi") throw new Error("sample did not parse");
  return r.scan.networks;
};

describe("bandAxis", () => {
  it("lays 5 GHz's three ranges across the width with breaks between, in order", () => {
    const a = bandAxis("5", 0, 1000, 20);
    expect(a.segments).toHaveLength(3);
    expect(a.breaks).toHaveLength(2);
    expect(a.segments[0]!.x0).toBe(0);
    expect(a.segments[2]!.x1).toBeCloseTo(1000);
    // Channel 36's centre is left of 100's, which is left of 149's.
    expect(a.x(5180)).toBeLessThan(a.x(5500));
    expect(a.x(5500)).toBeLessThan(a.x(5745));
  });

  it("clamps a frequency in a hole to the end of the range below it", () => {
    const a = bandAxis("5", 0, 1000, 20);
    expect(a.x(5400)).toBeCloseTo(a.segments[0]!.x1);
    expect(a.x(5000)).toBe(0);
  });

  it("gives every 20 MHz channel the same width", () => {
    const a = bandAxis("5", 0, 1000, 20);
    const w = (lo: number) => a.x(lo + 20) - a.x(lo);
    expect(w(5170)).toBeCloseTo(w(5490));
    expect(w(5490)).toBeCloseTo(w(5735));
  });
});

describe("stops", () => {
  it("are every channel on 2.4 GHz, whatever width is asked", () => {
    expect(tunerStops("2.4", 80).map((b) => b.primary)).toEqual(
      Array.from({ length: 13 }, (_, i) => i + 1),
    );
  });

  it("find the block a network is in, and the one nearest a frequency", () => {
    const stops = tunerStops("5", 80);
    const at = stopOf(stops, { ssid: "x", redacted: false, band: "5", channel: 157 });
    expect(stops[at!]!.primary).toBe(149);
    expect(stops[stopNear(stops, 5580)]!.primary).toBe(116);
  });
});

describe("hitsIn", () => {
  it("adds up to the score the suggestion ranks by", () => {
    const nets = sample();
    const others = nets.filter((n) => !n.current);
    for (const b of blocks("5", 80)) {
      const sum = hitsIn(b, others).reduce((s, h) => s + h.cost, 0);
      expect(sum).toBeCloseTo(scoreBlock(b, others).load);
    }
  });

  it("names who collides with your block on the sample, costliest first", () => {
    const nets = sample();
    const five = analyseWifi(nets).find((r) => r.band === "5")!;
    const mine = five.recommendation!.current!.block;
    const hits = hitsIn(
      mine,
      nets.filter((n) => !n.current),
    );
    expect(hits.map((h) => h.net.ssid)).toEqual(["Upstairs-5G", "Studio-AP"]);
    expect(hits.every((h) => h.frac === 1 && !h.partial)).toBe(true);
  });

  it("marks a 2.4 GHz neighbour two channels off as a partial overlap", () => {
    const ch3 = blocks("2.4", 20).find((b) => b.primary === 3)!;
    const [hit] = hitsIn(ch3, [
      { ssid: "n", redacted: false, band: "2.4", channel: 1, widthMHz: 20, signalDbm: -50 },
    ]);
    expect(hit!.partial).toBe(true);
    expect(hit!.overlapMHz).toBe(10);
  });
});

describe("blockCaveat", () => {
  it("warns off 2.4 GHz channels between 1, 6 and 11, and DFS blocks", () => {
    const b24 = blocks("2.4", 20);
    expect(blockCaveat(b24.find((b) => b.primary === 3)!)?.text).toMatch(/channel 1 and channel 6/);
    expect(blockCaveat(b24.find((b) => b.primary === 6)!)).toBeUndefined();
    expect(blockCaveat(blocks("5", 80).find((b) => b.primary === 116)!)?.text).toMatch(/DFS/);
    expect(blockCaveat(blocks("5", 80).find((b) => b.primary === 149)!)).toBeUndefined();
  });
  it("says first when a block is not allowed where you are", () => {
    const bd = { channels: [149, 153, 157, 161, 165], country: "BD" };
    const at = (p: number, w = 80) => blocks("5", w).find((b) => b.primary === p)!;
    expect(blockCaveat(at(36), bd)?.text).toMatch(/^Not allowed in BD: .*channels 149 to 165/);
    expect(blockCaveat(at(116), bd)?.text).toMatch(/^Not allowed/);
    expect(blockCaveat(at(149), bd)).toBeUndefined();
    expect(blockCaveat(at(36, 160), bd)?.tone).toBe("flag");
  });
});
