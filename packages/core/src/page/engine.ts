/**
 * Curated pages (page/definition.ts). Single mode shows one view, chosen from the tabs. Split view lays the views out
 * freely, starting from the page's design; each view exists once, and closing one sends it back to the tabs.
 * Panes opened by following links (the opened panes) go after the layout, and "Back to <page>" closes them.
 *
 * Opt-in: only `definePage` reaches this module. It puts the page's engine (`pageEngine`) on the page, and the
 * instance runs the page through `env.pageEngine`, so an app without a page ships none of it.
 *
 * This is the folder's door: the engine is made of the page's own steps (modes.ts), its views (views.ts), what the
 * free layout's steps ask of it (policy.ts), its commands (commands.ts), and the pure layouts they share (layouts.ts,
 * state.ts).
 */
import { UNSAFE_IDS } from "../layout/codec/validate";
import { PAGE, type PageEngine, type PageBase } from "./definition";
import { pageEn } from "./messages";
import { loadPrefs, savePrefs } from "./prefs";
import { settleViews } from "./layouts";
import { openPageStep, leavePage, setModeStep, showItem, reset } from "./modes";
import { showView, besidePreview, placeTab, showViewBeside } from "./views";
import { back, closing, opening, leaving, prefsToSave } from "./policy";
import { pageCommands } from "./commands";

export { openedPanes } from "./layouts";
export { pageTabState, besidePreview } from "./views";

/** The curated page's engine: what `definePage` puts on a page. */
export const pageEngine: PageEngine = {
  open: openPageStep,
  leave: leavePage,
  setMode: setModeStep,
  showView,
  showViewBeside,
  placeTab,
  showItem,
  back,
  closing,
  restored: (x, placed, keep) => settleViews(x.s.layout, placed, keep, x.ctx),
  reset,
  opening,
  leaving,
  prefsToSave,
  loadPrefs,
  savePrefs,
  besidePreview,
  commands: pageCommands,
  words: pageEn,
};

/**
 * Gives a curated page its engine, the code that runs it, for a framework adapter's own `definePage` (@jali/react's
 * calls it, and adds the parts that render the page). Apps use their adapter's `definePage`: a page made with this
 * alone renders no rail, header or tabs. Returns a copy of `page`; the fields are `page`'s own.
 */
export function definePageEngine<P extends PageBase<any, any>>(page: P): P {
  // A view's id is its pane's id, so it can't be one that names something on every object.
  for (const r of page.roles)
    if (UNSAFE_IDS.has(r.id))
      throw new Error(`Jali: "${r.id}" can't be a page role (it can't be a pane id).`);
  return { ...page, [PAGE]: pageEngine };
}
