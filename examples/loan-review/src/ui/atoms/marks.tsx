/** Small marks the views share: the application in review, a finding's tone, and a dash for nothing. */
import type { ReactNode } from "react";
import { CheckIcon, InfoIcon, WarningIcon, WarningOctagonIcon } from "@phosphor-icons/react";
import { useJaliState } from "jali-layout/react";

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

const TONE_ICON = {
  ok: <CheckIcon size={14} aria-hidden />,
  info: <InfoIcon size={14} aria-hidden />,
  warn: <WarningIcon size={14} aria-hidden />,
  risk: <WarningOctagonIcon size={14} aria-hidden />,
} satisfies Record<string, ReactNode>;
/** The tones a mark draws: the model's tones (model/signals) are these. */
type Tone = keyof typeof TONE_ICON;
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
