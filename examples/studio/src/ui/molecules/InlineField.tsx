/** A name edited in place (a speaker, a marker): Enter or leaving the field keeps the text, Esc keeps the old name. */
import { useRef, useState, type RefObject } from "react";

/** Put focus back after Enter or Esc: on the control that opened the field if it still lives in the same pane, else
 *  on `fallback` (the list whose row was being renamed). Blur leaves focus wherever the person moved it. */
function restoreFocus(
  opener: HTMLElement | null,
  input: HTMLInputElement | null,
  fallback?: RefObject<HTMLElement | null>,
) {
  const pane = input?.closest(".pane-body") ?? null;
  const usable =
    opener &&
    opener !== input &&
    opener !== document.body &&
    opener !== document.documentElement &&
    opener.isConnected &&
    !opener.closest('[role="dialog"], [role="alertdialog"], [inert]') &&
    opener.closest(".pane-body") === pane;
  (usable ? opener : fallback?.current)?.focus();
}

export function InlineField({
  value,
  label,
  className,
  returnFocus,
  onDone,
}: {
  value: string;
  /** The field's accessible name. */
  label: string;
  className?: string;
  /** Fallback focus target on Enter/Esc when what opened the field is gone (⌘K) or wasn't focusable (click). */
  returnFocus?: RefObject<HTMLElement | null>;
  /** The text to keep, or `null` for Esc. Called once. */
  onDone(text: string | null): void;
}) {
  const [text, setText] = useState(value);
  const [opener] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const finish = (v: string | null, viaKey: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
    if (viaKey) restoreFocus(opener, inputRef.current, returnFocus);
  };
  return (
    <input
      ref={inputRef}
      className={className}
      aria-label={label}
      value={text}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setText(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => finish(text, false)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== "Escape") return;
        e.preventDefault();
        finish(e.key === "Enter" ? text : null, true);
      }}
    />
  );
}
