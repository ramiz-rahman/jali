/**
 * Jali's dialogs, one at a time: the discard question over the chooser, over ⌘K, over Settings. The one beneath comes
 * back when the one above closes (core's `topDialog`). Each but the discard question is its feature's part
 * (`palette()`, `settings()`, `chooser()`): core keeps no dialog open whose feature the instance lacks, so the top one
 * is always drawable.
 */
import type { ReactNode } from "react";
import { topDialog, type DialogName } from "@jali/core/adapter";
import { ConfirmDiscard } from "../dialogs/ConfirmDiscard";
import { partOf } from "../features/feature-parts";
import { Guard } from "../chrome/Guard";
import { useStore, type ReactJaliStore } from "../state/context";
import { useUi } from "../state/select";

/** Each dialog by name, as the root draws it. */
const DIALOGS: Record<DialogName, (store: ReactJaliStore, extra: ReactNode) => ReactNode> = {
  confirm: () => <ConfirmDiscard />,
  chooser: (store) => {
    const Chooser = partOf(store.env, "chooser");
    return Chooser && <Chooser />;
  },
  palette: (store) => {
    const Palette = partOf(store.env, "palette");
    return Palette && <Palette />;
  },
  settings: (store, extra) => {
    const Settings = partOf(store.env, "settings");
    return Settings && <Settings>{extra}</Settings>;
  },
};

export function Dialogs({
  settingsExtra,
  onError,
}: {
  settingsExtra: ReactNode;
  onError?: ((error: unknown) => void) | undefined;
}) {
  const store = useStore();
  const top = useUi(topDialog);
  if (!top) return null;
  // A dialog that throws closes (as Esc does) and tells the host, so it never stays open in state, drawing nothing and
  // hiding the dialogs after it. Keyed by dialog: the next one starts clean.
  return (
    <Guard
      key={top}
      onError={(error) => {
        store.run("closeDialog", top);
        onError?.(error);
      }}
    >
      {DIALOGS[top](store, settingsExtra)}
    </Guard>
  );
}
