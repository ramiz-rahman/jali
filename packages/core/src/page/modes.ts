/**
 * A curated page's own steps (page/engine.ts): opening it (or arriving from a link), leaving it, Single or Split view,
 * another item, and Reset.
 */
import * as core from "../layout/engine";
import { zoomable } from "../layout/fit/overlay";
import type { Layout, ObjectRef } from "../layout/types";
import {
  readItem,
  viewOf,
  type ItemId,
  type OpenPage,
  type ViewMode,
  type PageBase,
} from "./definition";
import { refuse, type Outcome, type Snapshot } from "../state/commit/outcome";
import { say } from "../state/messages";
import type { PageState } from "../state/types";
import { keepOwnRef } from "../url/link-params";
import { preset } from "../actions/layout";
import type { Step } from "../actions/step";
import { unzoomed, openedPanes, rebind, withoutOpened, single, splitView, reopen } from "./layouts";
import { currentView, keep, label, needPage } from "./state";

/** Whether opening the page asks for anything but the page: a link, an item, a view or opened panes. */
const asksFor = (o: OpenPage) =>
  !!(o.fromUrl || o.item !== undefined || o.tab !== undefined || o.opened?.length);

/** Open the curated page (or arrive at it from a link). A link with opened panes needs Split view to show them. Asked
 *  for the page already open, with nothing else, there is nothing to do. */
export const openPageStep: Step<[OpenPage?]> = {
  check(x, o = {}) {
    const p = x.env.page;
    if (!p) return refuse("unavailable");
    // An item the page can't take: a link's falls back to the item before (or the first); an app's call is refused.
    if (!o.fromUrl && o.item !== undefined && readItem(o.item, p.firstItem) === undefined)
      return refuse("invalid");
    return x.s.page && !asksFor(o) ? refuse("nothing-to-do") : undefined;
  },
  run: (x, o) => openPage(x, o),
};

function openPage(x: Snapshot, o: OpenPage = {}): Outcome {
  const p = x.env.page!;
  const opened = openedOf(x, o);
  const page = pageStateOf(x, p, o, opened.length > 0);
  // Opened panes need Split view, but that is the link's need, not the person's choice: their mode stays theirs.
  const prefs = {
    ...keep(x, page.mode),
    mode: opened.length ? x.s.prefs.mode : page.mode,
  };
  const y = { ...x, s: { ...x.s, prefs } };
  const base =
    page.mode === "single"
      ? single(p, page.item, page.tab, x.ctx)
      : splitView(y, p, page.item, page.tab, false);
  const { layout, view } = reopen(base, opened, base.view.focused ?? page.tab, x.ctx);
  const { zoomed: _named, ...given } = o.view ?? {};
  const zoomed = zoomedOf(layout, o);
  return {
    op: o.fromUrl ? "arrive" : "mode",
    layout,
    view: { ...view, ...given, ...(zoomable(layout, zoomed) ? { zoomed } : {}) },
    msg: say(x).pageOpened(p.name, page.mode),
    patch: { page, prefs, peekSource: undefined, resizeMode: null },
    undo: [],
  };
}

/** The panes a link opened. What the address doesn't hold (`appOnly` and `link: false` params) stays on an opened pane
 *  still on screen. */
function openedOf(x: Snapshot, o: OpenPage): ObjectRef[] {
  const kinds = x.env.kinds.registry();
  const onScreen = core.tree.panes(x.s.layout.root).map((n) => n.ref);
  return (o.opened ?? []).map((ref) => (o.fromUrl ? keepOwnRef(kinds, ref, onScreen) : ref));
}

/** The page `o` opens: its item and view, else the page's as it was, else its first; Split view for opened panes. */
function pageStateOf(x: Snapshot, p: PageBase, o: OpenPage, opens: boolean): PageState {
  const prev = x.s.page;
  return {
    profile: p.id,
    item: itemOf(p, o, prev),
    tab: viewOf(p, o.tab)?.id ?? prev?.tab ?? p.home,
    mode: opens ? "split" : (prev?.mode ?? x.s.prefs.mode),
  };
}

const itemOf = (p: PageBase, o: OpenPage, prev: PageState | null) =>
  (o.item === undefined ? undefined : readItem(o.item, p.firstItem)) ?? prev?.item ?? p.firstItem;

/** A link's maximised pane, if the page's layout shows it (in Single view, only the view on screen). An opened pane is
 *  named by its place among those the link opened (`zoomOpened`), which are opened in that order after the views. */
const zoomedOf = (layout: Layout, o: OpenPage) =>
  o.zoomOpened ? openedPanes(core.tree.panes(layout.root))[o.zoomOpened - 1]?.id : o.view?.zoomed;

/** Back to the free layout: the person's own layout again. The page's mode and layout are kept for next time. */
export const leavePage: Step<[]> = {
  // A page-only app has no free layout to go back to.
  check: ({ s, env }) =>
    !s.page ? refuse("nothing-to-do") : !env.presets.length ? refuse("unavailable") : undefined,
  // The preset closes the page, as any way into the free layout does (`intoFreeLayout`).
  run: (x) => preset(x, x.s.presetId),
};

/** Single or Split view. Leaving Split view keeps its layout exactly, opened panes included, for coming back. */
export const setModeStep: Step<[ViewMode]> = {
  check: (x, mode) =>
    needPage(x) ?? (x.s.page!.mode === mode ? refuse("nothing-to-do") : undefined),
  run: (x, mode) => setMode(x, mode),
};

export function setMode(x: Snapshot, mode: ViewMode): Outcome {
  const p = x.env.page!,
    r = x.s.page!;
  if (r.mode === mode) return null;
  if (mode === "single") {
    const tab = currentView(x) ?? r.tab;
    const { layout, view } = single(p, r.item, tab, x.ctx);
    return {
      op: "mode",
      layout,
      view,
      msg: say(x).modeSingle(label(p, tab)),
      patch: { page: { ...r, mode, tab }, prefs: keep(x, mode), peekSource: undefined },
      undo: [],
    };
  }
  const { layout, view } = splitView(x, p, r.item, r.tab, true);
  return {
    op: "mode",
    layout,
    view,
    msg: say(x).modeSplit,
    patch: { page: { ...r, mode }, prefs: { ...x.s.prefs, mode } },
    undo: [],
    focusDom: view.focused,
  };
}

/** Another item: every view shows it, in place, and the previous item's opened panes close. */
export const showItem: Step<[ItemId]> = {
  check: (x, given) =>
    needPage(x) ??
    (readItem(given, x.env.page!.firstItem) === undefined ? refuse("invalid") : undefined),
  run: (x, given) => activate(x, given),
};

function activate(x: Snapshot, given: ItemId): Outcome {
  const p = x.env.page!,
    r = x.s.page!;
  const item = readItem(given, p.firstItem)!;
  if (r.item === item) return null;
  const page = { ...r, item };
  const saved = x.s.prefs.split;
  const prefs = {
    ...x.s.prefs,
    split: saved && r.mode === "single" ? withoutOpened(saved, x.ctx) : saved,
  };
  if (r.mode === "single") {
    const { layout, view } = single(p, item, r.tab, x.ctx);
    return {
      op: "activate",
      layout,
      view,
      msg: say(x).activated(p.itemNoun, item, 0),
      patch: { page, prefs, peekSource: undefined },
      undo: [],
    };
  }
  const dropped = openedPanes(x.m.panes).length;
  const view = unzoomed(x.s.view);
  const layout = core.refit(rebind(withoutOpened(x.s.layout, x.ctx), p, item), view, x.ctx);
  const focused = x.m.pane(view.focused)?.role
    ? view
    : core.focus(view, currentView(x) ?? r.tab, x.ctx);
  return {
    op: "activate",
    layout,
    view: focused,
    msg: say(x).activated(p.itemNoun, item, dropped),
    patch: { page, prefs, peekSource: undefined },
    undo: [],
    ...(dropped ? { geometry: "reshape" as const } : {}),
  };
}

/** Reset Split view to the design, dropping this person's layout. The opened panes stay. */
export const reset: Step<[]> = {
  check: (x) => needPage(x) ?? (x.s.page!.mode === "split" ? undefined : refuse("single-view")),
  run: (x) => resetPage(x),
};

function resetPage(x: Snapshot): Outcome {
  const p = x.env.page!,
    r = x.s.page!;
  const tab = currentView(x) ?? r.tab;
  const opened = openedPanes(x.m.panes).map((o) => o.ref);
  const y = { ...x, s: { ...x.s, prefs: { ...x.s.prefs, split: null } } };
  const base = splitView(y, p, r.item, tab, false);
  const { layout, view } = reopen(base, opened, base.view.focused ?? tab, x.ctx);
  return {
    op: "preset",
    layout,
    view,
    msg: say(x).pageReset,
    patch: {
      page: r,
      prefs: { ...x.s.prefs, split: null },
    },
    undo: [],
  };
}
