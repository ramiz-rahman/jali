/**
 * A pane's activity mark, drawn as the family's lamp in Jali's place (`<JaliRoot parts={{ activity }}>`): after a
 * pane's name, in a tab and in menus, and on the shelf and the "N folded" chip (`shape`). Lit orange while live (it
 * pulses, as the playing session's lamp does) and lit steady while working, amber for needs-you, red for an error, an
 * unlit lamp while loading. On the shelf, needs-you and an error keep their own shape, never colour alone: "!" and a
 * cross. Styled in styles/chrome.css by `data-activity`.
 */
import type { ActivityMarkProps } from "jali-layout/react";

/** The shelf's signs, where a lamp alone would be colour alone. */
const SIGN: Partial<Record<ActivityMarkProps["activity"], string>> = {
  "needs-you": "!",
  error: "×",
};

export function ActivityLamp({ activity, label, shape }: ActivityMarkProps) {
  const sign = shape ? SIGN[activity] : undefined;
  if (sign)
    return (
      <span className="activity-sign" data-activity={activity} aria-hidden>
        {sign}
      </span>
    );
  // On the shelf the chip says what its pane is doing; elsewhere the lamp is named.
  const named = shape
    ? { "aria-hidden": true }
    : { role: "img", "aria-label": label, title: label };
  return <span className="activity-lamp" data-activity={activity} {...named} />;
}
