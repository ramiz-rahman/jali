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

export { singular } from "./labels";
