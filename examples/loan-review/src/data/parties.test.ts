import { describe, expect, it } from "vite-plus/test";
import type { DataApi } from "@jali-examples/shared/data/types";
import { loadParties } from "./parties";

/** A data layer that has these applications and nothing else. */
const withApplications = (rows: Record<string, unknown>[]) =>
  ({ rows: async () => ({ rows, total: rows.length }) }) as unknown as DataApi;

describe("parties", () => {
  it("reads who each application is for, by the ids on it", async () => {
    const parties = await loadParties(
      withApplications([{ id: 4, borrower_id: 9, property_id: "12", loan_officer_id: 3 }]),
    );
    expect(parties(4)).toMatchObject({
      id: 4,
      borrower_id: 9,
      property_id: 12,
      loan_officer_id: 3,
    });
  });

  it("gives an application the database doesn't have ids no row has, so its views say it can't be found", async () => {
    const parties = await loadParties(withApplications([]));
    expect(parties(99)).toEqual({ id: 99, borrower_id: 0, property_id: 0, loan_officer_id: 0 });
  });
});
