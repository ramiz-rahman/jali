import { describe, expect, it } from "vite-plus/test";
import { purchase } from "./fixtures";
import { loanTerm, offTime, product, rateKind } from "./words";

describe("loans", () => {
  it("says how the rate moves", () => {
    expect(rateKind(purchase)).toBe("fixed");
    expect(rateKind({ rate_type: { kind: "arm", fixedYears: 7, adjustsMonths: 6 } })).toBe(
      "7/6 ARM",
    );
  });

  it("names the product, and a line's draw and repayment", () => {
    expect(product(purchase)).toBe("Conventional 30-year fixed");
    expect(product({ ...purchase, program: "Home equity", term_months: 180 })).toBe(
      "Home equity loan, 15-year fixed",
    );
    expect(product({ ...purchase, program: "HELOC" })).toBe("HELOC");
    expect(loanTerm({ program: "HELOC", term_months: 360 })).toBe(
      "10-year draw, 20-year repayment",
    );
    expect(loanTerm({ program: "HELOC", term_months: 360 }, true)).toBe("10-year draw");
    expect(loanTerm(purchase)).toBe("30-year");
  });
});

describe("payments", () => {
  const paid = { total: 12, onTime: 11, late: 0, missed: 1, lastOffDue: "2026-03-01" };
  it("says what wasn't on time, and when", () => {
    expect(offTime(paid)).toBe("1 missed, Mar 2026");
    expect(offTime({ ...paid, onTime: 9, late: 1, missed: 2 })).toBe(
      "1 late, 2 missed, latest Mar 2026",
    );
  });
});
