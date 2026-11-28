/** Capacity: DTI against the program's limits, reserves after closing, and how steady the income is. */
import type { Case } from "../case";
import { guidelines, type ProgramRules } from "../programs";
import type { Borrower } from "../rows";
import type { Qualifying } from "../underwriting";
import { reserveSpan } from "../words";
import { pct, plural, usd } from "../../ui/format";
import type { AreaCheck, Finding } from ".";

export const capacity: AreaCheck = ({ app, borrower }: Case, qualifying) => {
  if (!qualifying || !borrower) return [];
  const rules = guidelines(app.program);
  const out: Finding[] = [dti(qualifying, rules.dti), reserves(qualifying, rules.reserves)];
  const job = employment(borrower);
  if (job) out.push(job);
  return out;
};

/** Housing and other debts over income, against where the program starts to ask questions and its most. */
function dti({ backDti, frontDti }: Qualifying, limits: ProgramRules["dti"]): Finding {
  return {
    kind: "ratio",
    id: "dti",
    tone: backDti > limits.max ? "risk" : backDti > limits.soft ? "warn" : "ok",
    gauge: {
      label: "DTI",
      value: pct(backDti),
      at: backDti,
      limit: limits.max,
      scale: [0, 0.7],
      limitLabel: `max ${pct(limits.max, 0)}`,
      note: `housing ${pct(frontDti)}`,
    },
  };
}

/** Months of the new payment left after closing, against the months the program asks for. */
function reserves(qualifying: Qualifying, need: number): Finding {
  const months = qualifying.reserveMonths;
  return {
    kind: "ratio",
    id: "reserves",
    tone: months < 0 ? "risk" : months < need ? "warn" : months < 2 ? "info" : "ok",
    gauge: {
      label: "Reserves",
      value: months < 0 ? "Short" : reserveSpan(months),
      at: months,
      limit: need,
      scale: [0, 12],
      limitLabel: need ? `need ${need} mo` : "none required",
      note: `after ${usd(qualifying.cashToClose)} to close`,
    },
  };
}

/** Income that needs more than pay stubs to verify: self-employed, retired, or under two years in the job. */
function employment(borrower: Borrower): Finding | undefined {
  if (/self-employed/i.test(borrower.employer))
    return {
      kind: "note",
      id: "employment",
      tone: "info",
      text: "Self-employed",
      detail: "Two years of tax returns and a P&L to verify income",
    };
  if (/retired/i.test(borrower.job_title))
    return {
      kind: "note",
      id: "employment",
      tone: "info",
      text: "Retired: pension income",
      detail: "Award letters and 2 months of statements",
    };
  if (borrower.years_employed < 2)
    return {
      kind: "note",
      id: "employment",
      tone: "warn",
      text: `${plural(borrower.years_employed, "year")} in the current job`,
      detail: "Two-year history needed: verify the prior employer",
    };
  return undefined;
}
