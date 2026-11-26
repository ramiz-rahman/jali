/**
 * The app's mark: a prompt, running. A chevron in the accent and the cursor in the signal, the two inks the kit draws
 * with. Decoration beside the name, so it is hidden from assistive tech.
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 28 28"
      width="28"
      height="28"
      aria-hidden
      focusable="false"
    >
      <path className="mark-prompt" d="M5 6L14 14L5 22" />
      <path className="mark-cursor" d="M16 22H25" />
    </svg>
  );
}
