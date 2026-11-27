import { describe, expect, it } from "vite-plus/test";
import { fittingLabels } from "./axes";

describe("the chart's time labels", () => {
  const at = (...xs: number[]) => xs.map((x, i) => ({ at: x, label: String(i) }));

  it("leaves out a label its plot's edge would cut", () => {
    expect(fittingLabels(at(4, 100, 296), 300).map((l) => l.at)).toEqual([100]);
  });

  it("keeps each label clear of the one before, so a narrow chart shows fewer", () => {
    expect(fittingLabels(at(30, 60, 90, 120, 150), 300).map((l) => l.at)).toEqual([30, 90, 150]);
  });
});
