/**
 * How a write lands on the state (`reduceState`): the patch over it, then what must hold after any write (a mode that
 * ends with its pane ends), then a refit when the room or the pane cap changed. Pure.
 */
import * as core from "../layout/engine";
import type { Layout, LayoutContext } from "../layout/types";
import { PHONE_BELOW, type Env } from "../env";
import { objectKey } from "./pane-state";
import { reportMaps } from "./reports";
import type { UiState } from "./types";

let capKey: Layout | undefined;
let capIds: readonly string[] | undefined;
let capCount = 0;

/**
 * The most panes on screen in `s`: the person's setting, but never fewer than the panes of the initial layout or
 * preset (`presetPanes`) that are still there. A nine-pane initial layout or preset shows nine with the default cap of
 * eight (unless an explicit `paneCap` was passed or saved, or changed via `changeSettings`); once the person adds
 * panes, what they add meets the setting's cap again (and an initial pane they close gives its room up).
 */
function paneCapOf(s: Pick<UiState, "settings" | "presetPanes" | "layout">): number {
  const ids = s.presetPanes;
  if (!ids?.length) return s.settings.paneCap;
  if (s.layout !== capKey || ids !== capIds) {
    const set = new Set((capIds = ids));
    capCount = core.tree.panes((capKey = s.layout).root).filter((p) => set.has(p.id)).length;
  }
  return Math.max(s.settings.paneCap, capCount);
}

const areaOf = (env: Env, s: UiState) =>
  s.page && s.pageArea ? s.area : (env.docks?.area(s, env) ?? s.area);

/** The fitter's context for `s`. */
export const contextOf = (env: Env, s: UiState): LayoutContext => ({
  fit: { ...areaOf(env, s), gap: env.spacing.gap, kinds: env.kinds.registry() },
  paneCap: paneCapOf(s),
  ...(s.dir === "rtl" ? { dir: s.dir } : {}),
});

/** A rename belongs to its object: the pane showing another one, or gone, ends it, however that came about. */
function keptRenaming(env: Env, prev: UiState, next: UiState): UiState {
  const r = next.renaming;
  if (!r || (next.layout === prev.layout && r === prev.renaming)) return next;
  const shown = core.tree.panes(next.layout.root).find((p) => p.id === r.pane);
  return shown && objectKey(env.kinds, shown.ref) === r.object ? next : { ...next, renaming: null };
}

/** Resize mode is on the focused pane, as it was: focus moving on (the pane closed, tucked or left) or the maximised
 *  pane changing ends it, else its capture-phase keys would outlive it. */
function keptResizeMode(_env: Env, prev: UiState, next: UiState): UiState {
  const { resizeMode } = next;
  return resizeMode && (next.view.focused !== resizeMode || next.view.zoomed !== prev.view.zoomed)
    ? { ...next, resizeMode: null }
    : next;
}

/** Full screen is a pane maximised on the whole screen: the pane gone, or no longer maximised, ends it. */
function keptFullScreen(env: Env, prev: UiState, next: UiState): UiState {
  const { fullScreen } = next;
  if (
    !fullScreen ||
    (next.layout === prev.layout && next.view === prev.view && next.docks === prev.docks)
  )
    return next;
  const gone = !core.tree.find(next.layout.root, fullScreen) && !env.docks?.open(next, fullScreen);
  const unzoomed = prev.view.zoomed === fullScreen && next.view.zoomed !== fullScreen;
  return gone || unzoomed ? { ...next, fullScreen: undefined } : next;
}

/** The maps made from what panes report follow the reports, whoever wrote them (state/reports.ts): each keeps its
 *  object while what it says is unchanged. */
function keptReportMaps(_env: Env, prev: UiState, next: UiState): UiState {
  return next.paneReports === prev.paneReports
    ? next
    : { ...next, ...reportMaps(next.paneReports, prev) };
}

/** `s` refitted to its room, once every kind it shows is known. */
function refitLayout(env: Env, s: UiState, wasEmpty: boolean): UiState {
  const ctx = contextOf(env, s);
  if (!core.tree.panes(s.layout.root).every((p) => Object.hasOwn(ctx.fit.kinds, p.ref.kind)))
    return s;
  const fitted = core.refit(s.layout, s.view, ctx);
  // With no drawable room a new pane can take focus behind a tab. The same
  // folds may still fit on first display, so check visibility even then.
  if (fitted === s.layout && !wasEmpty) return s;
  // Let the phone switcher restore its saved desktop tabs. Otherwise an unfolding
  // can leave the focused pane behind another tab, especially after a zero-height start.
  const focused = !s.wide && s.view.focused;
  return { ...s, layout: focused ? core.reveal(fitted, focused, ctx) : fitted };
}

/** Derive `area` from the raw layout box and current `paneInset` when docks wrap a curated page. */
const keptPaneArea = (env: Env, prev: UiState, next: UiState) =>
  env.docks ? env.docks.paneArea(prev, next, env) : next;

/**
 * What holds after every write, in order: the maps made from the panes' reports follow them, and a mode that belongs
 * to a pane, or to its object, ends with it. A new such mode is one more entry.
 */
const KEPT: readonly ((env: Env, prev: UiState, next: UiState) => UiState)[] = [
  keptPaneArea,
  keptReportMaps,
  keptRenaming,
  keptResizeMode,
  keptFullScreen,
];

/** On a phone (Single view) the address stays as it was: widen, and the arrangement comes back (19 Nov 2026). */
const pastPhone = (env: Env, s: UiState) =>
  (s.pageArea ?? s.area).width >= (env.phone?.below ?? PHONE_BELOW);

/**
 * Size and cap changes come from outside the layout, so they refit it. A refit's folds are part of what is on screen,
 * so the address follows (once the size rests, `refit`): a link copied, or a reload at this size, reopens it. No
 * history entry and no `layout` event: it is no change the person made.
 */
function refitted(env: Env, prev: UiState, next: UiState, patch: Partial<UiState>) {
  const pa = areaOf(env, prev);
  const na = areaOf(env, next);
  const resized = pa.width !== na.width || pa.height !== na.height;
  if (!resized && paneCapOf(prev) === paneCapOf(next)) return { state: next, refit: false };
  const state = refitLayout(env, next, pa.width < 1 || pa.height < 1);
  const refit =
    state.layout !== patch.layout && state.layout !== prev.layout && pastPhone(env, state);
  return { state, refit };
}

/** `prev` with `patch` over it. Size and cap changes come from outside the layout, so they refit it. Link arrivals
 *  refit where they land. Computed whole, changing nothing, so a refit that throws leaves the state as it was. */
export function reduceState(env: Env, prev: UiState, patch: Partial<UiState>) {
  let next: UiState = { ...prev, ...patch };
  for (const kept of KEPT) next = kept(env, prev, next);
  return refitted(env, prev, next, patch);
}
