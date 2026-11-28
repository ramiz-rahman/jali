/** Where the tuner draws things: its tags, the stop under the pointer, the bell in front, and names that fit. */
import { describe, expect, it } from "vitest";
import { analyseWifi } from "#src/scans/channels.ts";
import { parseScan } from "#src/scans/detect.ts";
import { SAMPLE_WIFI } from "#src/scans/samples.ts";
import { centreOf, stopOf, tunerStops } from "./tuner-model";
import { TAG_H, tunerLayout } from "./tuner-layout";

const fiveGHz = () => {
  const r = parseScan(SAMPLE_WIFI);
  if (!r.ok || r.scan.kind !== "wifi") throw new Error("sample did not parse");
  const report = analyseWifi(r.scan.networks).find((b) => b.band === "5");
  if (!report?.recommendation) throw new Error("no 5 GHz report");
  const stops = tunerStops("5", report.recommendation.widthMHz);
  const nets = report.networks.map((net, index) => ({ net, index }));
  const mine = report.networks.find((n) => n.current);
  const at = mine ? (stopOf(stops, mine) ?? 0) : 0;
  return { report, stops, nets, at, rec: report.recommendation };
};

describe("tunerLayout", () => {
  const { stops, nets, at, rec } = fiveGHz();
  const g = tunerLayout({
    band: "5",
    nets,
    stops,
    at,
    mine: rec.current,
    best: rec.best.block,
    width: 640,
  });

  it("tags your block and the best one, the best a row up when it would sit on yours", () => {
    expect(g.tags.map((t) => t.kind)).toEqual(["you", "best"]);
    const [you, best] = g.tags;
    const near = best!.x0 < you!.x1 + 44 && best!.x1 > you!.x0 - 44;
    expect(best!.row).toBe(near ? 1 : 0);
  });

  it("puts the window on the stop whose centre is nearest the pointer", () => {
    stops.forEach((b, i) => expect(g.stopAt(g.x(centreOf(b)))).toBe(i));
  });

  it("finds the bell in front where bells stack, and nothing above them", () => {
    const front = g.stackOrder.at(-1)!;
    const mid = (front.x0 + front.x1) / 2;
    expect(g.bellAt(mid, front.top + 1)).toBe(front.m.index);
    expect(g.bellAt(mid, 0)).toBe(null);
  });

  it("keeps the names it draws inside the drawing and clear of each other", () => {
    expect(g.labels.length).toBeGreaterThan(0);
    for (const l of g.labels) {
      expect(l.cx - l.w / 2).toBeGreaterThanOrEqual(g.pad.left);
      expect(l.cx + l.w / 2).toBeLessThanOrEqual(g.right);
    }
    for (const a of g.labels)
      for (const b of g.labels) {
        if (a === b) continue;
        const apart =
          a.cx + a.w / 2 <= b.cx - b.w / 2 ||
          b.cx + b.w / 2 <= a.cx - a.w / 2 ||
          a.y <= b.y - TAG_H ||
          b.y <= a.y - TAG_H;
        expect(apart).toBe(true);
      }
  });

  it("says the block in words, for the slider", () => {
    expect(g.valueText).toMatch(/MHz.*% congestion/);
    expect(g.isMine).toBe(true);
  });
});
