/** Where a rate sits on the speed dial. */
import { describe, expect, it } from "vitest";
import { dialAt } from "./gauge";

describe("dialAt", () => {
  it("places rates on the log dial", () => {
    expect(dialAt(0.1)).toBe(0);
    expect(dialAt(10_000)).toBe(1);
    expect(dialAt(100)).toBeCloseTo(0.6);
    expect(dialAt(0.01)).toBe(0);
  });
});
