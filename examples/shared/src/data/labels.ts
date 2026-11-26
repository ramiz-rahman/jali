import type { ColumnFormat } from "./types";

/** What one row of a table is called: "order" for orders, "launch" for launches, "category" for categories. */
export function singular(name: string): string {
  if (name.endsWith("ies")) return name.replace(/ies$/, "y");
  if (/(ch|sh|ss|x)es$/.test(name)) return name.replace(/es$/, "");
  return name.replace(/s$/, "");
}

const money = new Set([
  "amount_cents",
  "price_cents",
  "total_cents",
  "unit_price_cents",
  "principal_cents",
  "savings_cents",
  "outstanding_cents",
]);
const json = new Set(["metadata_json", "payload_json", "preferences_json"]);
export function columnFormat(name: string): ColumnFormat | undefined {
  return money.has(name) ? "money" : json.has(name) ? "json" : undefined;
}
/** Query aliases retain the sample database's display conventions. */
export function resultFormat(name: string): ColumnFormat | undefined {
  return name.endsWith("_cents") ? "money" : name.endsWith("_json") ? "json" : undefined;
}
