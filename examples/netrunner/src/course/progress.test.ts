import { describe, expect, it } from "vitest";
import { fraction, parseProgress, readCount, visit } from "./progress";

describe("progress", () => {
  it("reads what was stored, and drops what is not the right shape", () => {
    expect(parseProgress(null)).toEqual({});
    expect(parseProgress("not json")).toEqual({});
    expect(parseProgress("[1]")).toEqual({});
    const stored = {
      tcp: { step: 2, read: [3, 0, 2, 2, -1, 1.5, "x"] },
      bad: { step: "x" },
      neg: { step: -1, read: [0] },
    };
    expect(parseProgress(JSON.stringify(stored))).toEqual({ tcp: { step: 2, read: [0, 2, 3] } });
  });

  it("reads an entry stored before pages were kept one by one as every page up to the furthest", () => {
    expect(parseProgress(JSON.stringify({ tcp: { step: 2, reached: 4 } }))).toEqual({
      tcp: { step: 2, read: [0, 1, 2, 3] },
    });
    expect(
      parseProgress(JSON.stringify({ tcp: { step: 0, reached: 1e9 } }))["tcp"]?.read,
    ).toHaveLength(64);
  });

  it("keeps the pages opened and the one the person is on, not the pages skipped", () => {
    let p = visit({}, "tcp", 0);
    p = visit(p, "tcp", 8);
    p = visit(p, "tcp", 3);
    expect(p["tcp"]).toEqual({ step: 3, read: [0, 3, 8] });
  });

  it("returns the same object when nothing changed", () => {
    const p = visit({}, "dns", 2);
    expect(visit(p, "dns", 2)).toBe(p);
  });

  it("is a fraction of the lesson’s pages opened, never past one", () => {
    expect(fraction({}, "dns", 9)).toBe(0);
    expect(fraction({ dns: { step: 8, read: [0, 8] } }, "dns", 9)).toBeCloseTo(2 / 9);
    expect(readCount({ dns: { step: 8, read: [0, 3, 12] } }, "dns", 9)).toBe(2);
  });
});
