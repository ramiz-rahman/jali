/** Development only (layout/build.ts calls it behind the literal test a production build drops). */
import { devMessage } from "../dev-message";
import type { PaneNode } from "./types";

const said = new Set<string>();

/** A link written by hand that goes nowhere: a wrong id would only show as a pane that never follows. */
export function warnBadLinks(panes: readonly PaneNode[]): void {
  const ids = panes.map((p) => p.id);
  for (const { id, linkedTo, follows } of panes) {
    const wrong =
      linkedTo !== undefined && !ids.includes(linkedTo)
        ? `linkedTo: "${linkedTo}", and no pane has that id (there are: ${ids.join(", ")})`
        : follows && linkedTo === undefined
          ? "follows: true and no linkedTo, so it follows nothing"
          : undefined;
    const text = wrong && devMessage("J015", `pane "${id}" has ${wrong}`);
    if (!text || said.has(text)) continue;
    said.add(text);
    console.warn(text);
  }
}
