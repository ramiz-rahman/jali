/** Loan review's book, as the data layer loads it (loan-book.ts). Moves with it to examples/loan-review. */
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { createDataLayer } from "./index";
import { applicationFacts, LOAN_BOOK, loanBook } from "./loan-book";

describe("the loan book", () => {
  const { api } = createDataLayer(loanBook);
  beforeAll(() => api.ready(), 30000);

  it("loads every table; application facts match the rows", async () => {
    const catalog = await api.catalog();
    expect(catalog.map((t) => t.name)).toEqual(loanBook.tables);
    expect(catalog.find((t) => t.name === "loan_applications")!.rowCount).toBe(
      LOAN_BOOK.applications,
    );
    for (const id of [1, 7, 36]) {
      const app = await api.record("loan_applications", String(id));
      const f = applicationFacts(id);
      expect(app).toMatchObject({
        borrower_id: f.borrower,
        property_id: f.property,
        loan_officer_id: f.officer,
      });
      expect(await api.record("borrowers", String(f.borrower))).toMatchObject({
        loan_officer_id: f.officer,
      });
    }
    const borrower = await api.record("borrowers", "9");
    expect(await api.relations("borrowers", borrower!)).toContainEqual(
      expect.objectContaining({ table: "mortgages", where: { borrower_id: 9 } }),
    );
  });

  it("shows an amount as money, as the shared panes always have", async () => {
    const payments = (await api.catalog()).find((t) => t.name === "payments")!;
    expect(payments.columns.find((c) => c.name === "amount_cents")?.format).toBe("money");
    expect(payments.columns.find((c) => c.name === "due_on")?.format).toBeUndefined();
  });
});
