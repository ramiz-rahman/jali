import { describe, expect, it } from "vite-plus/test";
import * as f from "../../ui/format";
import { barTime, fittingLabels, timeLabels } from "./axes";

describe("the chart's time labels", () => {
  const at = (...xs: number[]) => xs.map((x, i) => ({ at: x, label: String(i) }));

  it("leaves out a label its plot's edge would cut", () => {
    expect(fittingLabels(at(4, 100, 296), 300).map((l) => l.at)).toEqual([100]);
  });

  it("keeps each label clear of the one before, so a narrow chart shows fewer", () => {
    expect(fittingLabels(at(30, 60, 90, 120, 150), 300).map((l) => l.at)).toEqual([30, 90, 150]);
  });
});

describe("each range's times", () => {
  // Daily bars at noon UTC, so a day is the same day in any time zone near it.
  const DAY = 86_400_000;
  const from = Date.UTC(2026, 10, 2, 12); // Monday 2 November 2026
  const days = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      const time = from + i * DAY;
      return { time, open: 1, high: 1, low: 1, close: 1, volume: 0 };
    });
  const t = from + 3 * DAY;

  it("reads a bar's time as the range does: the minute, the day and minute, the date", () => {
    expect(barTime("1D", t)).toBe(f.hhmm(t));
    expect(barTime("5D", t)).toBe(`${f.weekday(t)} ${f.hhmm(t)}`);
    for (const r of ["1M", "6M", "1Y"] as const) expect(barTime(r, t)).toBe(f.day(t));
  });

  it("labels every third hour of today, those still to come too", () => {
    const labels = timeLabels([{ ...days(1)[0]!, time: Date.UTC(2026, 10, 2) }], "1D", 1440, 1440);
    expect(labels).toHaveLength(8);
    expect(labels.map((l) => l.i)).toEqual(labels.map((_, k) => labels[0]!.i + k * 180));
  });

  it("labels each day over five days, each week over a month, each month beyond", () => {
    expect(timeLabels(days(5), "5D", 240, 1440)).toEqual(
      days(5).map((b, i) => ({ i, label: f.weekday(b.time) })),
    );
    // The week turns on Sunday: getDay() goes back to 0.
    const month = days(31);
    expect(timeLabels(month, "1M", 31, 1440)).toEqual(
      [6, 13, 20, 27].map((i) => ({ i, label: f.day(month[i]!.time) })),
    );
    const year = days(366);
    const firsts = year.flatMap((b, i) => (i > 0 && new Date(b.time).getDate() === 1 ? [i] : []));
    for (const r of ["6M", "1Y"] as const)
      expect(timeLabels(year, r, 366, 1440).map((l) => l.i)).toEqual(firsts);
    expect(timeLabels(year, "1Y", 366, 1440)[0]?.label).toBe("Dec");
  });
});
