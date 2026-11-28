/**
 * Where a row stands, in the review's words (model/statuses.ts): a status as a badge in a table or a view's head,
 * and an application's as the header's pill, with its icon. The words are the status table's; the icons are here.
 */
import {
  CheckCircleIcon,
  ClockIcon,
  ListChecksIcon,
  PauseCircleIcon,
  QuestionIcon,
  WarningIcon,
  type Icon,
} from "@phosphor-icons/react";
import {
  APPLICATION_STATUS,
  statusWords,
  type ApplicationStatus,
  type Status,
} from "../../model/statuses";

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

/** Each application status's icon, in the pill. */
const STATUS_ICON: Record<ApplicationStatus, Icon> = {
  pending: ClockIcon,
  approved: CheckCircleIcon,
  conditions: ListChecksIcon,
  suspended: PauseCircleIcon,
  unknown: QuestionIcon,
};

/** Where an application stands: a soft pill in its colour, its icon before the words. */
export function StatusPill({ status }: { status: ApplicationStatus }) {
  const I = STATUS_ICON[status];
  return (
    <span className="lr-pill" data-status={status}>
      <I size={15} weight="fill" aria-hidden />
      {APPLICATION_STATUS[status].label}
    </span>
  );
}
