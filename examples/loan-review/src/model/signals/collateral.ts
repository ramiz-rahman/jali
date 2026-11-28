/** Collateral: LTV (or CLTV) against the program's limit, the appraisal, flood zone, condo and mortgage insurance. */
import type { Case } from "../case";
import { guidelines, isPurchase, isSecondLien, maxLtv } from "../programs";
import type { Application, Property } from "../rows";
import { inFloodZone, LIMIT_TOLERANCE, type Qualifying } from "../underwriting";
import { pct, usd } from "../../ui/format";
import type { AreaCheck, Finding } from ".";

export const collateral: AreaCheck = ({ app, property }: Case, qualifying) => {
  if (!qualifying || !property) return [];
  return [
    ltv(app, qualifying),
    appraisal(app, property),
    flood(property),
    condo(property),
    insurance(app, qualifying),
  ].filter((f): f is Finding => !!f);
};

/** The loan against the home (combined with the first mortgage, for a second lien), against the program's cap. */
function ltv(app: Application, qualifying: Qualifying): Finding {
  const cap = maxLtv(app);
  const secondLien = isSecondLien(app);
  const ratio = qualifying.limitedLtv;
  const over = ratio > cap + LIMIT_TOLERANCE;
  return {
    kind: "ratio",
    id: "ltv",
    // At a no-down-payment program's 100% is how it is meant to be used, not a squeeze.
    tone: over ? "risk" : cap >= 1 ? "info" : ratio > cap - 0.02 ? "warn" : "ok",
    gauge: {
      label: secondLien ? "CLTV" : "LTV",
      value: pct(ratio),
      at: ratio,
      limit: cap,
      scale: [0, 1.1],
      limitLabel: `max ${pct(cap)}`,
      note: secondLien ? "with the first mortgage" : `on ${usd(qualifying.basis)}`,
    },
  };
}

/** A purchase appraised under its price. */
function appraisal(app: Application, property: Property): Finding | undefined {
  const price = app.purchase_price_cents;
  if (!isPurchase(app) || price == null || property.value_cents >= price) return undefined;
  return {
    kind: "note",
    id: "appraisal",
    tone: "warn",
    text: `Appraised ${usd(price - property.value_cents)} under price`,
    detail: `${usd(property.value_cents)} against a ${usd(price)} contract`,
  };
}

const flood = (property: Property): Finding | undefined =>
  inFloodZone(property)
    ? {
        kind: "note",
        id: "flood",
        tone: "warn",
        text: `Flood zone ${property.flood_zone}`,
        detail: "Flood insurance required: not yet in the payment",
      }
    : undefined;

const condo = (property: Property): Finding | undefined =>
  property.property_type === "Condominium"
    ? {
        kind: "note",
        id: "condo",
        tone: "info",
        text: "Condominium",
        detail: `Project review and HOA questionnaire · ${usd(property.monthly_hoa_cents)} a month dues`,
      }
    : undefined;

/** The program's mortgage insurance, when the payment carries it. */
function insurance(app: Application, qualifying: Qualifying): Finding | undefined {
  const rules = guidelines(app.program).insurance;
  if (!rules || !qualifying.housing.mortgageInsurance) return undefined;
  const forLife =
    rules.kind === "premium" &&
    rules.lifeAboveLtv !== undefined &&
    qualifying.ltv > rules.lifeAboveLtv;
  return {
    kind: "note",
    id: "mi",
    tone: "info",
    text: rules.label,
    detail: `${usd(qualifying.housing.mortgageInsurance)} a month${forLife ? ", for the life of the loan" : ""}`,
  };
}
