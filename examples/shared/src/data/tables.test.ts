import { describe, expect, it } from "vite-plus/test";
import { singular } from "./tables";

describe("table names", () => {
  it("names one row of a table", () => {
    expect(singular("orders")).toBe("order");
    expect(singular("addresses")).toBe("address");
    expect(singular("categories")).toBe("category");
    expect(singular("launches")).toBe("launch");
    expect(singular("satellites")).toBe("satellite");
    expect(singular("loan_officers")).toBe("loan_officer");
  });
});
