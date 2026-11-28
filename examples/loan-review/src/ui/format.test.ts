import { describe, expect, it } from "vite-plus/test";
import { counted, day, monthDay, monthYear, when } from "./format";

describe("dates", () => {
  it("says a date day first, in UTC", () => {
    expect(day("2026-11-04")).toBe("4 Nov 2026");
    expect(day("2026-11-04T23:30:00Z")).toBe("4 Nov 2026");
    expect(day("2026-09-01")).toBe("1 Sep 2026");
    expect(monthDay("2026-11-04T09:00:00Z")).toBe("4 Nov");
    expect(monthYear("2021-06-15")).toBe("Jun 2021");
  });

  it("adds the time when there is one", () => {
    expect(when("2026-11-02T09:05:00Z")).toBe("2 Nov 2026, 09:05");
    expect(when("2026-11-02")).toBe("2 Nov 2026");
  });

  it("says what isn't a date as it came", () => {
    expect(day("soon")).toBe("soon");
    expect(when("soon")).toBe("soon");
  });
});

describe("counts", () => {
  it("says a count as a reader does, and the plural before it is known", () => {
    expect(counted(0, "other application")).toBe("No other applications");
    expect(counted(1, "mortgage")).toBe("1 mortgage");
    expect(counted(5, "application")).toBe("5 applications");
    expect(counted(13, "loan")).toBe("13 loans");
    expect(counted(undefined, "other application")).toBe("Other applications");
  });
});
