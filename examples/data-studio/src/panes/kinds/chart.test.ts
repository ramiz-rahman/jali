import { describe, expect, it } from "vite-plus/test";
import { axisTicks, figure, pickChartColumns } from "./chart";

describe("the chart", () => {
  it("picks a text column across and a number that isn't an id up", () => {
    expect(
      pickChartColumns([{ region: "Dhaka", id: 1, amount: 5 }], ["region", "id", "amount"]),
    ).toEqual({ x: "region", y: "amount" });
  });
  it("marks its axis at round numbers within the data", () => {
    expect(axisTicks(0, 1504)).toEqual([0, 500, 1000, 1500]);
    expect(axisTicks(0, 52)).toEqual([0, 20, 40]);
    expect(axisTicks(-30, 70)).toEqual([0, 50]);
    expect(axisTicks(0, 0)).toEqual([0]);
  });
  it("writes a bar's value in full, and only a very large one short", () => {
    expect(figure(1190)).toBe("1,190");
    expect(figure(27596)).toBe("27,596");
    expect(figure(2_400_000)).toBe("2.4M");
  });
});
