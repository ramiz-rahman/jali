/**
 * The facts an underwriter reads first about an application, which its header shows under the name: how much,
 * against what (a purchase's price, else the home's value, as the ratios' basis reads them: underwriting.ts), the
 * program and when it came in. Pure.
 */
import { day, usd } from "../ui/format";
import type { Application, Property } from "./book";
import { amountLabel, product } from "./words";

export interface Headline {
  id: "amount" | "price" | "value" | "program" | "submitted";
  label: string;
  value: string;
}

/** The headline facts; the home's value reads "…" until the property has loaded. */
export const headlineFacts = (app: Application, property: Property | undefined): Headline[] => [
  { id: "amount", label: amountLabel(app), value: usd(app.amount_cents) },
  app.purchase_price_cents
    ? { id: "price", label: "Purchase price", value: usd(app.purchase_price_cents) }
    : { id: "value", label: "Home value", value: property ? usd(property.value_cents) : "…" },
  { id: "program", label: "Program", value: product(app) },
  { id: "submitted", label: "Submitted", value: day(app.submitted_at) },
];
