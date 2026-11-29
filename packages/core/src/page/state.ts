/** What a curated page's steps read of the snapshot: the page open, the view in use, a view's name, and what the
 *  person keeps of the page (page/engine.ts). */
import { viewOf, type ViewMode, type PageBase } from "./definition";
import { refuse, type Snapshot } from "../state/commit/outcome";
import type { PagePrefs } from "./prefs";

/** The view the person is working in: the focused pane's, else the most recent one focused. */
export function currentView({ s, m }: Snapshot): string | undefined {
  return [s.view.focused, ...s.view.focusHistory].map((id) => m.pane(id)?.role).find(Boolean);
}

/** What the person keeps when the split layout leaves the screen. */
export function keep(x: Snapshot, mode?: ViewMode): PagePrefs {
  const r = x.s.page;
  return {
    mode: mode ?? r?.mode ?? x.s.prefs.mode,
    split: r?.mode === "split" ? x.s.layout : x.s.prefs.split,
  };
}

export const label = (p: PageBase, id: string | undefined) => viewOf(p, id)?.label ?? id ?? "";

/** The page's steps that need it open, and the page. */
export const needPage = ({ s, env }: Snapshot) =>
  env.page && s.page ? undefined : refuse("unavailable");
