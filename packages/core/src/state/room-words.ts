/**
 * What the panes say when the room changes them: panes folded into tabs or unfolded, and two panes stacking (stacked
 * view, or either side of a fold). The rules and words are core's; an adapter says them when its layout shows the
 * change (React's workspace/announce.ts). Not the store's own: an instance no adapter renders has no live region to
 * read them, and would ship them for nothing.
 */
import type { NodeId } from "../layout/types";
import type { Messages } from "./messages";
import type { Model } from "./model";

/** Which panes folded into tabs since `was` (the folded panes before the room changed), or unfolded; nothing one pane
 *  at a time, where nothing tiles. An action that folds says so itself, in its own words: this is for the room alone.
 *  The names as they are now. */
export function foldWords(
  was: readonly NodeId[],
  m: Pick<Model, "folded" | "onePane" | "pane" | "title">,
  said: Messages["announcements"],
): string | undefined {
  if (m.onePane) return undefined;
  const before = new Set(was),
    now = new Set(m.folded);
  const added = m.folded.filter((id) => !before.has(id));
  const removed = was.filter((id) => !now.has(id) && m.pane(id));
  if (added.length) return said.folded(added.map((id) => m.title(id)));
  if (removed.length) return said.unfolded(removed.map((id) => m.title(id)));
  return undefined;
}

/** What is said as two panes stack, naming them (the names as they are now). */
export function stackWords(m: Pick<Model, "stacked" | "title">, said: Messages["announcements"]) {
  const pair = m.stacked;
  if (!pair) return undefined;
  const [a, b] = [m.title(pair.top), m.title(pair.bottom)];
  return pair.hinge ? said.foldSplit(a, b) : said.stacked(a, b);
}
