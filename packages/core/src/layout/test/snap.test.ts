import { describe, expect, it } from "vite-plus/test";
import { snapToCentre } from "..";

describe("centre snap hysteresis", () => {
  it.each([
    [496, false, 500],
    [504, false, 500],
    [495, false, 495],
    [505, false, 505],
    [492, true, 500],
    [508, true, 500],
    [491, true, 491],
    [509, true, 509],
    [500, false, 500],
  ] as const)("snaps %s with previous state %s to %s", (value, snapped, expected) => {
    expect(snapToCentre(value, 500, snapped)).toBe(expected);
  });
});
