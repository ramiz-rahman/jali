import type { Messages, PaneActivity } from "@jali/core";
import { warnUnknown } from "@jali/core/adapter";
import { useStore } from "../state/context";
import { useContext } from "react";
import { useJaliIcons } from "../icons/context";
import { Guard } from "../ui/Guard";
import { PartsContext } from "../ui/parts";

declare const process: { env: { NODE_ENV?: string } };

/**
 * One activity model. Headers, tabs and the switcher show a dot with a label (an error's only for screen readers: its
 * title and icon take the colour, pane.css); an app's own mark replaces both (`<JaliRoot parts={{ activity }}>`); the shelf shows a shape as well as a
 * colour (ring, dot, "!", cross), never colour alone. Loading reads as working on the shelf; live is a dot that breathes slowly. Both are public parts
 * (`.jali-activity`, `.jali-activity-shape`), each with its `data-activity`, so an app can draw its own marks.
 */
const ACTIVITY: Record<
  PaneActivity,
  {
    label?: "loading" | "working" | "live" | "needsYou" | "error";
    shelf?: { shape: "ring" | "dot" | "need" | "fail"; state: string };
  }
> = {
  idle: {},
  loading: { label: "loading", shelf: { shape: "ring", state: "working" } },
  working: { label: "working", shelf: { shape: "ring", state: "working" } },
  live: { label: "live", shelf: { shape: "dot", state: "live" } },
  "needs-you": { label: "needsYou", shelf: { shape: "need", state: "needs-you" } },
  error: { label: "error", shelf: { shape: "fail", state: "failed" } },
};

/** What an activity says ("Working", "Needs you"); idle says nothing. */
export const activityLabel = (words: Messages["pane"], a: PaneActivity | undefined) =>
  a && a !== "idle" ? words[ACTIVITY[a].label!] : undefined;

/** The shelf's shape and state for an activity: "working", "live", "needs-you", "failed"; idle has none. */
export const shelfActivity = (a: PaneActivity | undefined) => (a ? ACTIVITY[a].shelf : undefined);

/** A pane's activity mark: `activity` is what the pane reported (`useActivity`); `shape` draws the shelf's mark. */
export function Activity(props: { activity: PaneActivity | undefined; shape?: boolean }) {
  try {
    if (process.env.NODE_ENV !== "production") warnUnknown("Activity", props);
  } catch {
    /* no `process`: production */
  }
  const { activity: a, shape = false } = props;
  const words = useStore().messages.pane;
  const icon = useJaliIcons();
  const label = activityLabel(words, a);
  const Own = useContext(PartsContext).activity;
  if (!a || a === "idle" || !label) return null;
  // The app's own mark (`<JaliRoot parts={{ activity }}>`), in Jali's place; one that throws draws nothing.
  if (Own)
    return (
      <Guard>
        <Own activity={a} label={label} shape={shape} />
      </Guard>
    );
  if (!shape)
    return (
      <span
        // An error's is for screen readers alone: its title and icon take the colour (pane.css).
        className={`jali-activity jali-activity-${a}${a === "error" ? " jali-sr-only" : ""}`}
        data-activity={a}
        title={label}
        aria-label={label}
        role="img"
      />
    );
  const s = ACTIVITY[a].shelf!;
  if (s.shape === "ring" || s.shape === "dot")
    return (
      <span
        className={`jali-activity-shape jali-ra jali-ra-${s.shape}`}
        data-shape={s.shape}
        data-activity={s.state}
        aria-hidden
      />
    );
  if (s.shape === "need")
    return (
      <span
        className="jali-activity-shape jali-ra jali-ra-need"
        data-shape="need"
        data-activity={s.state}
        aria-hidden
      >
        !
      </span>
    );
  return (
    <span
      className="jali-activity-shape jali-ra jali-ra-fail"
      data-shape="fail"
      data-activity={s.state}
      aria-hidden
    >
      <icon.activityError size={8} aria-hidden />
    </span>
  );
}
