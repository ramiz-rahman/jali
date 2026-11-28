/**
 * The decision, the underwriter's to make. While an application waits: the three ways to decide it (statuses.ts,
 * `DECISIONS`), Approve the primary. Once decided: a way to reopen it, and the next application that waits as the
 * primary, where Approve was. Where it stands is the pill beside the name (header.tsx, `StatusPill`), said once. A
 * processor has nothing to press here (workspace/persona.ts), and nor has a status the review doesn't know.
 *
 * Deciding writes the application's status to the sample database, which the queue and every view read: the queue
 * moves it below what still waits and its count drops. The sample lives in the page, so a reload starts it afresh.
 */
import { useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  CheckIcon,
  ListChecksIcon,
  PauseIcon,
  type Icon,
} from "@phosphor-icons/react";
import { useJali } from "jali-layout/react";
import { useUpdateRow } from "@jali-examples/shared/data/hooks";
import { useBorrowerName } from "../data/hooks";
import type { Application } from "../model/book";
import { DECISIONS, isDecidable, isWaiting, type ApplicationStatus } from "../model/statuses";
import { PERSONA } from "../workspace/persona";
import { useQueue } from "./queue/use-queue";

export function Decision({ app }: { app: Application }) {
  const update = useUpdateRow();
  const { page } = useJali();
  const { rows } = useQueue();
  const name = useBorrowerName();
  // After a press the buttons give way to the pill: focus goes on to what follows, rather than to the page's top.
  const [decided, setDecided] = useState(false);
  const after = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (decided && !isWaiting(app)) {
      after.current?.focus();
      setDecided(false);
    }
  }, [decided, app]);

  const decide = (status: ApplicationStatus) =>
    update.mutate(
      { table: "loan_applications", id: String(app.id), patch: { status } },
      { onSuccess: () => setDecided(status !== "pending") },
    );
  if (PERSONA !== "underwriter" || !isDecidable(app)) return null;

  if (isWaiting(app))
    return (
      <div className="lr-decide" role="group" aria-label="Decision">
        {DECISIONS.map((d) => {
          const I = BUTTON_ICON[d.status];
          return (
            <button
              key={d.status}
              type="button"
              className="lr-btn"
              data-decision={d.status}
              aria-label={d.verb === d.short ? undefined : d.verb}
              disabled={update.isPending}
              onClick={() => decide(d.status)}
            >
              <I size={15} weight="bold" aria-hidden />
              {d.short}
            </button>
          );
        })}
      </div>
    );

  const next = rows.find((r) => isWaiting(r) && r.id !== app.id);
  return (
    <div className="lr-decided">
      <span className="lr-decided-acts">
        <button
          type="button"
          className="lr-text-btn"
          ref={next ? undefined : after}
          disabled={update.isPending}
          onClick={() => decide("pending")}
        >
          Reopen
        </button>
        {next ? (
          <button
            type="button"
            className="lr-btn lr-next"
            ref={after}
            onClick={() => page?.showItem(next.id)}
          >
            <span className="lr-next-label">Next: {name(next.borrower_id)}</span>
            <ArrowRightIcon size={15} weight="bold" aria-hidden />
          </button>
        ) : null}
      </span>
    </div>
  );
}

const BUTTON_ICON: Record<(typeof DECISIONS)[number]["status"], Icon> = {
  approved: CheckIcon,
  conditions: ListChecksIcon,
  suspended: PauseIcon,
};
