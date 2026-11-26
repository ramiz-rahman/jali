/** The sample's tables (sample-sql.ts): a fictional shop, and the fictional US home-lending book Loan review reviews. */
export const SAMPLE_TABLES = [
  "customers",
  "orders",
  "order_items",
  "products",
  "suppliers",
  "reviews",
  "addresses",
  "categories",
  "audit_log",
  "sample_orders",
  "loan_applications",
  "borrowers",
  "properties",
  "mortgages",
  "payments",
  "loan_officers",
] as const;

import { singular } from "./labels";
export { singular } from "./labels";

/** The sample table an audit entry names ("order" is orders), for Data Studio's audit log. */
export function entityTable(type: string): string | undefined {
  return SAMPLE_TABLES.find((table) => singular(table) === type || table === type);
}
