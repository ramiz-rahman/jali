/**
 * Who each application is for (its borrower, property and loan officer), read from the database once, before the
 * page opens. Jali binds a page's views to an item synchronously (`definePage({ bind })`), so the bindings are read
 * here up front and handed to the workspace (workspace/index.ts: `createLoanReview(parties)`), whose page binds its
 * views from them. The sample is the review's own and nothing in Loan review edits it, so what is read at the start
 * stays true for the visit.
 */
import type { DataApi } from "@jali-examples/shared/data/types";
import { BOOK, type Application } from "../model/book";
import { reader } from "../model/codec";
import { MOST } from "./hooks";

/** Every application's parties by application id: the ids on it, named as the database names them. */
export type Parties = (
  application: number,
) => Pick<Application, "id" | "borrower_id" | "property_id" | "loan_officer_id">;

/** Reads the ids on an application and nothing else, so an application the review can't otherwise read still opens. */
const { id, borrower_id, property_id, loan_officer_id } = BOOK.loan_applications.columns;
const partiesOf = reader({ id, borrower_id, property_id, loan_officer_id });

/**
 * Reads every application's parties. Called once, before the workspace is made. An application the database
 * doesn't have (a stale link) is given ids no row has, so each view bound to them says it can't be found.
 */
export async function loadParties(api: DataApi): Promise<Parties> {
  const { rows } = await api.rows("loan_applications", { limit: MOST.applications });
  const byId = new Map(rows.map(partiesOf).map((a) => [a.id, a]));
  return (item) =>
    byId.get(item) ?? { id: item, borrower_id: 0, property_id: 0, loan_officer_id: 0 };
}
