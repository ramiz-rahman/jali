/** Loan review's database, as the shared data layer loads it: a fictional US home lender's book (generate.ts makes its rows). */
import type { Dataset } from "@jali-examples/shared/data/types";
import { fillLoanBook, loanBookTables } from "./generate";

type Value = string | number | null;
const quote = (s: string) => "'" + s.replaceAll("'", "''") + "'";
const literal = (v: Value) => (v === null ? "NULL" : typeof v === "number" ? String(v) : quote(v));

/** The book's tables and rows, as SQL: a hundred rows a statement. */
function statements() {
  const out = [...loanBookTables];
  fillLoanBook((table, rows) => {
    for (let i = 0; i < rows.length; i += 100)
      out.push(
        `INSERT INTO ${table} VALUES ${rows
          .slice(i, i + 100)
          .map((r) => `(${r.map(literal).join(",")})`)
          .join(",")};`,
      );
  });
  return out;
}

export const loanBook: Dataset = {
  tables: [
    "loan_applications",
    "borrowers",
    "properties",
    "mortgages",
    "payments",
    "loan_officers",
  ],
  async load(db) {
    await db.exec(statements().join("\n"));
  },
  // Money as the shared record and grid show it: an amount. The designed views read every other figure themselves.
  format: (column) => (column === "amount_cents" ? "money" : undefined),
};

export { applicationFacts, LOAN_BOOK } from "./generate";
