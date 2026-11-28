/**
 * The examples' toasts, with Sonner: Jali's own (a closed pane offers Undo), the app's (`notify`), and where they
 * show (`JaliToaster`). `toast()` and `<Toaster>` must come from one Sonner, so an app takes both from here.
 */
import { Toaster, toast, type ToasterProps } from "sonner";
import { useJali, useJaliEvent, useJaliTheme } from "jali-layout/react";
import type { Jali } from "jali-layout";

/** Sonner's own `toast`, for a kind of toast that is the app's (an error that stays, with its own action). */
export { toast };

const undoAction = (onClick: () => void) => ({ label: "Undo", onClick });

/** "⌘K ⌘Z to undo": the keys of "Undo last close or tuck", when it has any. */
const undoKeysOf = (jali: Jali) => {
  const k = jali.keymap.label("pane.undo_close");
  return k ? `${k} to undo` : "";
};

/**
 * Jali's toasts as Sonner's: an error as an error, an undo toast with Undo, which runs Jali's undo. `undoKeys`: the
 * description says the keys that undo too. `duration`: how long each stays, in ms (Sonner's own by default).
 */
export function useJaliToasts({
  undoKeys = false,
  duration,
}: { undoKeys?: boolean; duration?: number } = {}) {
  const jali = useJali();
  const stay = duration === undefined ? {} : { duration };
  useJaliEvent("toast", (t) => {
    if (t.error) toast.error(t.title, { description: t.description, ...stay });
    else
      toast(t.title, {
        description:
          t.undo && undoKeys
            ? [t.description, undoKeysOf(jali)].filter(Boolean).join(" · ")
            : t.description,
        action: t.undo ? undoAction(() => jali.actions.undo()) : undefined,
        ...stay,
      });
  });
}

/** The app's own toast: a short message, with Undo when the change can be undone. */
export const notify = (text: string, options?: { undo?: (() => void) | undefined }) =>
  toast(text, options?.undo ? { action: undoAction(options.undo) } : undefined);

/** Sonner's toaster in Jali's theme, each toast with the examples' `toast` class. Where it sits is the app's. */
export function JaliToaster(props: Omit<ToasterProps, "theme" | "toastOptions">) {
  return <Toaster theme={useJaliTheme()} toastOptions={{ className: "toast" }} {...props} />;
}
