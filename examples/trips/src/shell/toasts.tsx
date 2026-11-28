/**
 * Every toast, with Sonner: the app's own (a plan change says what it did, with its own Undo: the kit's `notify`, the
 * services' way to tell the person something) and Jali's (a closed pane offers Undo), in one place, worded alike.
 */
import { JaliToaster, useJaliToasts } from "@jali-examples/shared/kit/toasts";

/** Jali's toasts, and where every toast shows: above the status line, in the theme. */
export function Toasts() {
  useJaliToasts();
  return (
    <JaliToaster position="bottom-center" offset={{ bottom: 44 }} mobileOffset={{ bottom: 44 }} />
  );
}
