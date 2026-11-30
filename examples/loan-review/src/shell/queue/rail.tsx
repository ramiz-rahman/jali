/**
 * The queue as a list, at the left from 768px up (on phones the header's sheet shows it: sheet.tsx). J/K or the
 * arrows move through it while it has focus (character keys are scoped to focus, WCAG 2.1.4, so a grid's J/K in a
 * view never moves the queue); F6 reaches it (`data-pane-region`). Choosing one makes it the page's item.
 *
 * Collapsed (chrome.ts), it is a slim strip: where this application sits in the queue, and the queue as a column of
 * squares, one per application (amber while it waits, the open one in blue), still a listbox that J/K and clicks move:
 * each option is a row or a square (`QueueOption`), and queue.css draws the list or the strip.
 */
import { useEffect, useRef } from "react";
import { useListKeys } from "@jali-examples/shared/ui/lib/useListKeys";
import { useBorrowerName } from "../../data/hooks";
import type { Application } from "../../model/book";
import { APPLICATION_STATUS, isWaiting } from "../../model/statuses";
import { purposeShort } from "../../model/words";
import { monthDay, plural, usdShort } from "../../ui/format";
import { useChrome } from "../chrome";
import { CollapseToggle } from "../collapse-toggle";
import { Portrait } from "../../ui/atoms/portrait";
import { useQueue } from "./use-queue";

export function QueueRail({
  item,
  showItem,
  sheet = false,
}: {
  item: number;
  showItem: (item: number) => void;
  /** In the phone's sheet: always the full list, with nothing to collapse. */
  sheet?: boolean;
}) {
  const { rows, waiting, unread } = useQueue();
  const name = useBorrowerName();
  const collapsed = useChrome().queue && !sheet;
  const list = useRef<HTMLDivElement>(null);
  const at = rows.findIndex((r) => r.id === item);
  const onKey = useListKeys(rows.length, at, (i) => {
    const row = rows[i];
    if (row) showItem(row.id);
  });
  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>("[aria-selected=true]");
    el?.scrollIntoView({ block: "nearest" });
    if (list.current?.contains(document.activeElement)) el?.focus({ preventScroll: true });
  }, [at, collapsed]);

  return (
    <aside className="rail" data-collapsed={collapsed ? "" : undefined} aria-label="Queue">
      <div className="rail-head">
        <div className="rail-title">
          <b>Underwriting queue</b>
          <span className="pk-meta">
            <span className="rail-count">{waiting}</span> waiting
            {unread.length ? (
              <span className="rail-unread" title={unread.join("\n")}>
                {" · "}
                {plural(unread.length, "application")} can't be read
              </span>
            ) : null}
          </span>
        </div>
        {sheet ? null : (
          <CollapseToggle part="queue" collapsed={collapsed} className="rail-toggle" />
        )}
      </div>
      <div className="rail-pos" aria-hidden>
        <b>{at + 1}</b>
        <span>{rows.length}</span>
      </div>
      <div
        className={collapsed ? "rq-map" : "rq-list"}
        role="listbox"
        aria-label="Loan applications"
        ref={list}
        data-pane-region="queue"
        onKeyDown={onKey}
      >
        {rows.map((r, i) => (
          <QueueOption
            key={r.id}
            collapsed={collapsed}
            app={r}
            borrower={name(r.borrower_id)}
            selected={r.id === item}
            focusable={r.id === item || (at < 0 && i === 0)}
            onChoose={() => showItem(r.id)}
          />
        ))}
      </div>
    </aside>
  );
}

/** One application in the queue, as either form shows it. */
interface OptionProps {
  app: Application;
  borrower: string;
  selected: boolean;
  focusable: boolean;
  onChoose: () => void;
}

/** What an option is to the listbox, in either form: chosen, focusable, clicked. */
const optionAttrs = ({ app, selected, focusable, onChoose }: OptionProps) => ({
  role: "option",
  "aria-selected": selected,
  tabIndex: focusable ? 0 : -1,
  "data-status": app.status,
  onClick: onChoose,
});

/**
 * One application in the queue: a row in the list (the applicant's photo, who and how much, then the program and
 * purpose, and when it came in or where it stands), or a square in the strip, named for a screen reader with what the
 * row says and where it stands. It is the same element in either form, so switching the form (Mod+B) keeps the focus
 * on it and J/K keep moving through the queue.
 */
function QueueOption(p: OptionProps & { collapsed: boolean }) {
  const { app, borrower, collapsed } = p;
  const { label, short } = APPLICATION_STATUS[app.status];
  const who = `${borrower}, ${usdShort(app.amount_cents)} ${app.program} ${purposeShort(app.purpose)}`;
  return (
    <div
      className={collapsed ? "rq-dot" : "rq-item"}
      aria-label={collapsed ? `${who}, ${label}` : undefined}
      title={collapsed ? who : undefined}
      {...optionAttrs(p)}
    >
      {collapsed ? null : (
        <>
          <Portrait name={borrower} className="rq-photo" />
          <div className="rq-body">
            <div className="rq-line">
              <span className="rq-name">{borrower}</span>
              <span className="rq-amount pk-mono">{usdShort(app.amount_cents)}</span>
            </div>
            <div className="rq-line pk-meta">
              <span className="rq-product">
                <span className="rq-program" data-program={app.program}>
                  {app.program}
                </span>{" "}
                {purposeShort(app.purpose)}
              </span>
              {isWaiting(app) ? (
                <span className="rq-status">{monthDay(app.submitted_at)}</span>
              ) : (
                <span className="rq-status" title={label}>
                  {short}
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
