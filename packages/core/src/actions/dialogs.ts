/** Closing whichever of the instance's dialogs is named: the one close an adapter needs (Esc, or a dialog that threw). */
import type { Outcome, Snapshot } from "../state/commit/outcome";
import type { DialogName } from "../state/dialogs";
import { closeChooser } from "./choose";
import { keepEditing } from "./content";
import { closePalette, closeSettings } from "./layout";

const CLOSE: Record<DialogName, (x: Snapshot) => Outcome> = {
  // The discard question closes as Keep editing: the held change is refused.
  confirm: keepEditing,
  chooser: closeChooser,
  palette: closePalette,
  settings: closeSettings,
};

/** Close dialog `name`; nothing when it isn't open. */
export const closeDialog = (x: Snapshot, name: DialogName): Outcome => CLOSE[name](x);
