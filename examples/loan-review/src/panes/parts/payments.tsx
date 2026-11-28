/** A mortgage's payments as dots, oldest first, said for a screen reader as how many were on time. */
import type { Payment } from "../../model/rows";
import { paidOf } from "../../model/underwriting";
import { onTime } from "../../model/words";
import { Dash } from "../../ui/atoms/marks";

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
