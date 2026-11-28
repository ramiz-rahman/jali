/** Marks that say a row's standing in the review's words: a status badge, and payments as dots. */
import { WarningIcon } from "@phosphor-icons/react";
import type { Payment } from "../../model/rows";
import { statusWords, type Status } from "../../model/statuses";
import { paidOf } from "../../model/underwriting";
import { onTime } from "../../model/words";
import { Dash } from "../../ui/atoms/marks";

/** A status as a reader says it, coloured by what it asks of them, with a warning sign when its table says so. */
export function StatusMark({ status }: { status: Status }) {
  const { label, warn } = statusWords(status);
  return (
    <span className="rv-status" data-status={status}>
      {warn ? <WarningIcon size={12} aria-hidden /> : null}
      {label}
    </span>
  );
}

/** Payments as marks, oldest first: filled on time, amber late, red ring missed. */
export function Payments({ rows }: { rows: Payment[] | undefined }) {
  if (!rows) return <span className="rv-dots is-loading" aria-hidden />;
  if (!rows.length) return <Dash />;
  const label = onTime(paidOf(rows), "payments");
  return (
    <span className="rv-dots" role="img" aria-label={label} title={label}>
      {rows.map((r, i) => (
        <i key={i} data-status={r.status} />
      ))}
    </span>
  );
}
