/** The tuner's shapes and label placement. */
import { describe, expect, it } from "vitest";
import { bracketPath, placeLabels } from "./geometry";

describe("the tuner's geometry", () => {
  it("keeps the first of two overlapping labels, and drops one off the edge", () => {
    expect(
      placeLabels(
        [
          { x: 50, y: 20, w: 40, h: 12 },
          { x: 60, y: 22, w: 40, h: 12 },
          { x: 150, y: 20, w: 40, h: 12 },
          { x: 195, y: 20, w: 40, h: 12 },
        ],
        0,
        200,
      ),
    ).toEqual([true, false, true, false]);
  });

  it("draws four corners", () => {
    expect(bracketPath(0, 0, 100, 50, 10).match(/M/g)).toHaveLength(4);
  });
});
