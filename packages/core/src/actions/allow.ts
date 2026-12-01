/**
 * What may happen to a pane: the app's rules. Each step names the controls it uses (actions/step.ts) and the store asks
 * them before it runs, so every way in (a button, a key, ⌘K, a tab's menu or a drag) obeys the same answer, and the
 * chrome, asking the same gate (`can`), only draws what is allowed.
 *
 * Each level can only take away: Jali's own rules (a lone pane has no maximise, a phone no drag), then the kind
 * (`definePane({ allow })`, what its content can handle), then the instance (`createJali({ allow })`: defaults, or a
 * function for "it depends"). Everything is allowed by default; `popOut` needs its feature, `popOut()`.
 */
import type { NodeId, PaneNode } from "../layout/types";
import type { ViewMode } from "../page/definition";
import { refuse, type RefusalStep, type Snapshot } from "../state/commit/outcome";
import { say } from "../state/messages";
import { hasFeature } from "../features/feature";

/** Things that can happen to a pane. `move` covers dragging it, the move keys, merging into tabs, pulling a tab out
 *  and reordering tabs; `resize` the dividers beside it; `open` opening new panes from it (a link opens in the peek
 *  sheet instead, and Split, New tab and Open beside are refused). */
export type PaneControl =
  | "open"
  | "close"
  | "tuck"
  | "maximise"
  | "fullScreen"
  | "move"
  | "resize"
  | "pin"
  | "popOut";

export const PANE_CONTROLS: readonly PaneControl[] = [
  "open",
  "close",
  "tuck",
  "maximise",
  "fullScreen",
  "move",
  "resize",
  "pin",
  "popOut",
];

/** `false` turns a control off; `true` (or leaving it out) leaves it to the other levels. */
export type PaneAllow = Partial<Record<PaneControl, boolean>>;

/** What an instance's `allow` function is asked about. */
export interface AllowContext {
  action: PaneControl;
  pane: PaneNode;
  /** The preset the layout came from, if it did. */
  presetId?: string;
  /** The curated page, while one is open. */
  page?: { mode: ViewMode; item?: string } | null;
}

/** An instance's rule: `false` refuses; `true` or nothing leaves it to the other levels. */
export type AllowRule = (ctx: AllowContext) => boolean | undefined | void;

/** An instance's `allow`: its defaults, and `when` for "it depends" (a preset, a curated page, a view). */
export type Allow = PaneAllow & { when?: AllowRule };

/** Whether `action` may happen to pane `id`. */
export function allows(
  { s, m, env }: Snapshot,
  id: NodeId | undefined,
  action: PaneControl,
): boolean {
  const pane = id ? m.pane(id) : undefined;
  if (!pane) return true;
  if (env.kinds.get(pane.ref.kind)?.allow?.[action] === false) return false;
  const rule = env.allow;
  if (rule?.[action] === false) return false;
  // Pop out only where the instance has it (the `popOut()` feature, which brings the window).
  if (action === "popOut" && !hasFeature(env, "popOut")) return false;
  if (!rule?.when) return true;
  return rule.when({ action, pane, ...ruleContext(s) }) !== false;
}

/** What an app's rule about a pane is told of the workspace (`allow.when`, a `buttons` function): the preset the
 *  layout came from, and the curated page while one is open. */
export const ruleContext = (
  s: Snapshot["s"],
): { presetId?: string; page: { mode: ViewMode; item?: string } | null } => ({
  ...(s.presetId ? { presetId: s.presetId } : {}),
  page: s.page
    ? { mode: s.page.mode, ...(s.page.item !== undefined ? { item: String(s.page.item) } : {}) }
    : null,
});

/** The refusal when `action` isn't allowed for `id`, said as the person hears it; undefined when it is. */
export function notAllowed(
  x: Snapshot,
  id: NodeId | undefined,
  action: PaneControl,
): RefusalStep | undefined {
  return allows(x, id, action)
    ? undefined
    : refuse("not-allowed", say(x).notAllowed(action, x.m.title(id)));
}
