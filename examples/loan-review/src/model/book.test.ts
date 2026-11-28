import { describe, expect, it } from "vite-plus/test";
import { sampleDatabaseSql } from "@jali-examples/shared/data/sample-sql";
import { BOOK, parse, rateType, readEach } from "./book";
import { first, purchase } from "./fixtures";
import { isDecidable, isOpen, isWaiting, queueOrder, statusWords } from "./statuses";

/** The sample's rows as the database holds them: the rate type as its words. */
const application = { ...purchase, rate_type: "Fixed" };
const mortgage = { ...first(), rate_type: "Fixed" };

describe("the loan book", () => {
  it("reads every column the database has, and no other", () => {
    const sql = sampleDatabaseSql();
    for (const [name, t] of Object.entries(BOOK)) {
      const ddl = new RegExp(`CREATE TABLE ${name} \\((.*)\\);`).exec(sql)?.[1] ?? "";
      const columns = ddl.split(/,\s*/).map((c) => c.trim().split(/\s+/)[0]);
      expect(Object.keys(t.columns), name).toEqual(columns);
    }
  });

  it("reads a list row by row: a row it doesn't know is left out with why, and the others are read", () => {
    const { read, unread } = readEach("loan_applications", [
      application,
      { ...application, id: 99, program: "Portfolio" },
      { ...application, id: 100 },
    ]);
    expect(read.map((a) => a.id)).toEqual([application.id, 100]);
    expect(unread).toEqual([expect.stringMatching(/^Row 99: program "Portfolio"/)]);
  });

  it("reads how the rate moves", () => {
    expect(rateType("Fixed")).toEqual({ kind: "fixed" });
    expect(rateType("Variable")).toEqual({ kind: "variable" });
    expect(rateType("7/6 ARM")).toEqual({ kind: "arm", fixedYears: 7, adjustsMonths: 6 });
  });

  it("reads a status as its kind's", () => {
    const paidOff = parse.mortgages({ ...mortgage, status: "paid off" });
    expect(paidOff.status).toBe("paid off");
    expect(isOpen(paidOff)).toBe(false);
    expect(isOpen(parse.mortgages({ ...mortgage, status: "delinquent" }))).toBe(true);
  });

  it("reads a status it doesn't know as unknown: marked, nothing to decide, listed last", () => {
    const app = parse.loan_applications({ ...application, id: 5, status: "escalated" });
    expect(app.status).toBe("unknown");
    expect(isDecidable(app)).toBe(false);
    expect(isWaiting(app)).toBe(false);
    expect(statusWords(app.status)).toMatchObject({ label: "Unknown", warn: true });
    expect([app, { id: 9, status: "approved" as const }].sort(queueOrder).map((a) => a.id)).toEqual(
      [9, 5],
    );
    expect(parse.mortgages({ ...mortgage, status: "in forbearance" }).status).toBe("unknown");
  });

  it("can't read a program it doesn't know, rather than underwrite it by another's rules", () => {
    expect(() => parse.loan_applications({ ...application, id: 7, program: "Portfolio" })).toThrow(
      'Row 7: program "Portfolio" isn\'t one the review knows',
    );
    expect(() => parse.loan_applications(application)).not.toThrow();
  });

  it("puts what waits for a decision first in the queue, then by number", () => {
    const apps = [
      { id: 1, status: "approved" },
      { id: 3, status: "pending" },
      { id: 2, status: "pending" },
      { id: 4, status: "conditions" },
    ] as const;
    expect([...apps].sort(queueOrder).map((a) => a.id)).toEqual([2, 3, 4, 1]);
  });
});
