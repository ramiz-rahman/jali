/**
 * What the panes say when the room changes them, as the store measures it: panes folded into tabs or unfolded, and two
 * panes stacking (stacked view, or either side of a fold). An action that folds or stacks says so itself, in its own
 * words; these are for the room alone. Said by the store, so every adapter's live region reads the same.
 */
import type { Messages } from "./messages";
import type { Model } from "./model";
import type { UiState } from "./types";

/** Which panes folded into tabs, or unfolded, between `before` and `after` (not one pane at a time, where nothing
 *  tiles). The names as they are now. */
export function foldWords(
  before: Model,
  after: Model,
  said: Messages["announcements"],
): string | undefined {
  if (after.onePane) return undefined;
  const was = new Set(before.folded),
    now = new Set(after.folded);
  const added = after.folded.filter((id) => !was.has(id));
  const removed = before.folded.filter((id) => !now.has(id) && after.pane(id));
  if (added.length) return said.folded(added.map((id) => after.title(id)));
  if (removed.length) return said.unfolded(removed.map((id) => after.title(id)));
  return undefined;
}

/** The pair stacked view shows (as placement() stacks them: one pane at a time, no curated page, and the keyboard down
 *  unless across a fold), as a key: "" when none. */
export function stackKey(m: Model, s: UiState): string {
  const pair = m.onePane && !s.page ? m.stacked : undefined;
  return pair && (!s.keyboardUp || pair.hinge) ? `${pair.top} ${pair.bottom}` : "";
}

/** Says once when two panes stack, naming them. */
export const stackWords = (m: Model, said: Messages["announcements"]) => {
  const pair = m.stacked!;
  const [a, b] = [m.title(pair.top), m.title(pair.bottom)];
  return pair.hinge ? said.foldSplit(a, b) : said.stacked(a, b);
};
