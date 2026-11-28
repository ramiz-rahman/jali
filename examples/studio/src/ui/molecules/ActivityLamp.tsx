/**
 * A pane's activity mark, drawn as the family's lamp in Jali's place (`<JaliRoot parts={{ activity }}>`): after a
 * pane's name, in a tab and in menus, and on the shelf and the "N folded" chip (`shape`). Lit orange while live (it
 * pulses, as the playing session's lamp does) and lit steady while working, amber for needs-you, red for an error, an
 * unlit lamp while loading. On the shelf, needs-you and an error keep their own shape, never colour alone: "!" and a
 * cross. Styled in styles/chrome.css by `data-activity`.
 */
import type { ActivityMarkProps } from "jali-layout/react";

export function ActivityLamp({ activity, label, shape }: ActivityMarkProps) {
  if (shape && (activity === "needs-you" || activity === "error"))
    return (
      <span className="activity-sign" data-activity={activity} aria-hidden>
        {activity === "needs-you" ? "!" : "×"}
      </span>
    );
  // On the shelf the chip says what its pane is doing; elsewhere the lamp is named.
  return shape ? (
    <span className="activity-lamp" data-activity={activity} aria-hidden />
  ) : (
    <span
      className="activity-lamp"
      data-activity={activity}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}
