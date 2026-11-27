/**
 * Small marks the views share: a status badge, the application in review, a signal's tone, payments as dots, a
 * person's initials, and a dash for nothing.
 */
import type { ReactNode } from "react";
import { CheckIcon, InfoIcon, WarningIcon, WarningOctagonIcon } from "@phosphor-icons/react";
import { useJaliState } from "jali-layout/react";
import type { Payment } from "../../model/rows";
import { statusWords, type Status } from "../../model/statuses";
import type { Tone } from "../../model/signals";
import { paidOf } from "../../model/underwriting";
import { onTime } from "../../model/words";
import { Portrait } from "../../page/portrait";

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

/**
 * "Viewing" beside application `id` when it is the page's item: which row is the one on this page, in words that
 * no status uses ("In review" is the status of every application waiting).
 */
export function ViewingTag({ id }: { id: number }) {
  const current = useJaliState((s) => s.page?.item);
  return id === current ? <span className="rv-tag">Viewing</span> : null;
}

/** A muted dash: nothing to show in a cell. */
export const Dash = () => <span className="rv-muted">–</span>;

const TONE_ICON: Record<Tone, ReactNode> = {
  ok: <CheckIcon size={14} aria-hidden />,
  info: <InfoIcon size={14} aria-hidden />,
  warn: <WarningIcon size={14} aria-hidden />,
  risk: <WarningOctagonIcon size={14} aria-hidden />,
};
/** What a tone says to a screen reader, where the icon and its colour say it to the eye. */
const TONE_WORDS: Record<Tone, string> = {
  ok: "Meets the guideline",
  info: "To note",
  warn: "To look at",
  risk: "Issue",
};
export const ToneIcon = ({ tone }: { tone: Tone }) => (
  <span className="rv-tone" data-tone={tone} role="img" aria-label={TONE_WORDS[tone]}>
    {TONE_ICON[tone]}
  </span>
);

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

/** A person's initials, or, for an applicant with one on file, their photo (page/portrait.tsx). */
export const Avatar = ({ name }: { name: string | undefined }) => (
  <Portrait name={name} className="rv-avatar" />
);
