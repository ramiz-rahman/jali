/** Credit: the score against the program's minimum, and how the borrower has paid their mortgages with us. */
import type { Case } from "../case";
import { guidelines } from "../programs";
import type { Application, Borrower, Mortgage, Payment } from "../book";
import { NEAR_MINIMUM, SCORE_SCALE, scoreBand, STRONG_SCORE } from "../scores";
import { isDelinquent } from "../statuses";
import { paidOf, paidTone } from "../underwriting";
import { offTime, onTime } from "../words";
import { plural } from "../../ui/format";
import type { AreaCheck, Finding } from ".";

export const credit: AreaCheck = ({ app, borrower, mortgages, payments }: Case) => {
  const out: Finding[] = [];
  if (borrower) out.push(score(app, borrower.credit_score));
  if (mortgages && payments) out.push(history(mortgages, payments, borrower));
  return out;
};

/** The score against the program's minimum: close to it is to look at, strong from `STRONG_SCORE`. */
function score(app: Application, score: number): Finding {
  const { minScore } = guidelines(app.program);
  return {
    kind: "ratio",
    id: "score",
    tone:
      score < minScore
        ? "risk"
        : score < minScore + NEAR_MINIMUM
          ? "warn"
          : score >= STRONG_SCORE
            ? "ok"
            : "info",
    gauge: {
      label: "Credit score",
      value: String(score),
      at: score,
      limit: minScore,
      scale: SCORE_SCALE,
      limitLabel: `min ${minScore}`,
      note: scoreBand(score).toLowerCase(),
    },
  };
}

/** The borrower's record with us: delinquent, new to us, paid late, on time, or paid off. */
function history(
  mortgages: Mortgage[],
  payments: Payment[],
  borrower: Borrower | undefined,
): Finding {
  const paid = paidOf(payments);
  const behind = mortgages.find(isDelinquent);
  if (behind)
    return {
      kind: "note",
      id: "history",
      tone: "risk",
      text: "A mortgage is delinquent",
      detail: `${behind.program} loan #${behind.id}, ${plural(paid.missed, "payment")} missed`,
    };
  if (!mortgages.length)
    return {
      kind: "note",
      id: "history",
      tone: "info",
      text: borrower?.first_time_buyer ? "First-time homebuyer" : "No mortgage with us yet",
      detail: "No mortgage payment history on file",
    };
  if (paid.total && paidTone(paid) === "warn")
    return {
      kind: "note",
      id: "history",
      tone: "warn",
      text: `${plural(paid.late + paid.missed, "late payment")} in 12 months`,
      detail: `${offTime(paid)} · ${onTime(paid)}`,
    };
  if (paid.total)
    return {
      kind: "note",
      id: "history",
      tone: "ok",
      text: "Every payment on time",
      detail: `${plural(paid.total, "payment")} in the last 12 months`,
    };
  return {
    kind: "note",
    id: "history",
    tone: "ok",
    text: "Earlier mortgages paid in full",
    detail: `${plural(mortgages.length, "loan")} on file`,
  };
}
