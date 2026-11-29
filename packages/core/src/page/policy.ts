/**
 * What the free layout's own steps ask of a curated page (page/engine.ts, actions/layout-policy.ts): how a close goes,
 * how a link opens, what leaving the page keeps, and what the page saves for the person. And Back to the page, which
 * closes the opened panes as any close does.
 */
import * as core from "../layout/engine";
import type { Edge, LayoutContext, NodeId, ObjectRef } from "../layout/types";
import type { PageClosing, PageOpening } from "./definition";
import { refuse, type Snapshot } from "../state/commit/outcome";
import { messagesOf, say } from "../state/messages";
import type { PagePrefs } from "./prefs";
import type { UiState } from "../state/types";
import { openPaneFor, showExisting } from "../actions/open";
import { peekSheet } from "../actions/peek-sheet";
import { closeMany } from "../layout/ops/close";
import { layoutNeeded, type Step } from "../actions/step";
import { closed } from "../actions/close";
import type { ClosingOptions } from "../actions/layout-policy";
import {
  unzoomed,
  openedPanes,
  placeAfterArrangement,
  withoutOpened,
  settleViews,
  viewInFront,
  openedPlace,
} from "./layouts";
import { currentView, keep, label } from "./state";
import { goToView } from "./views";

/**
 * Close every pane opened by following links, as one close: the views stay as they are now, with what the person did
 * to them meanwhile (a resize, Keep, where they put them). Undo (⌘K ⌘Z) reopens only those panes, in their slots.
 */
export const back: Step<[]> = {
  check: (x) =>
    x.s.page
      ? openedPanes(x.m.panes).length
        ? undefined
        : refuse("nothing-to-do", say(x).nothingOpened)
      : refuse("unavailable"),
  // It closes every opened pane: one the app keeps (`allow` close false) keeps them all, as `close` would.
  control: (x) => openedPanes(x.m.panes).map((p) => ["close", p.id] as const),
  run(x) {
    const r = x.s.page!;
    const name = x.env.page?.name ?? "page";
    const opened = openedPanes(x.m.panes).map((p) => p.id);
    // The views keep their sizes, a resize made meanwhile included: none takes an opened pane's room as its own.
    const plan = closing(x, opened, "closeOthers", {
      keepSizes: true,
      focus: x.m.pane(x.s.view.focused)?.role ? undefined : (currentView(x) ?? r.tab),
    });
    if ("op" in plan) return plan;
    return closed(
      x,
      plan,
      "close",
      say(x).backToPage(name, opened.length),
      messagesOf(x).toasts.backToPage(name, opened.length),
    );
  },
};

/**
 * Closing panes on the page, for every close (`close`, Close other tabs, Back): its views go back to the page tabs,
 * never closed for good, and the other panes close, as one change with one undo entry. Single view has no layout to
 * take a view out of. The page's rule for every close is checked here, on what the close leaves, with its tabs and
 * focus (`focus`) as they end: a view in front. A view behind another pane's tab is brought to the front, and focused;
 * with none to bring, the close is refused. All of it before anything changes, so a check that asks gets the refusal
 * the action would give.
 */
export function closing(
  x: Snapshot,
  ids: readonly NodeId[],
  kind: "close" | "closeOthers",
  o: ClosingOptions = {},
): PageClosing {
  const { m, ctx } = x;
  const views = ids.filter((id) => m.pane(id)?.role);
  const names = views.map((id) => label(x.env.page!, m.pane(id)!.role));
  const last = () => refuse("last-pane", names[0] && say(x).lastView(names[0]));
  const noLayout = views.length ? layoutNeeded(x) : undefined;
  if (noLayout) return noLayout;
  // Views first: what closes is recorded where it is once they are out, so Undo never puts it beside a hidden view.
  let layout = x.s.layout,
    view = unzoomed(x.s.view);
  for (const id of views) {
    const r = core.hide(layout, view, id, ctx);
    if (!r.ok) return r.reason === "last" ? last() : refuse("blocked");
    ({ layout, view } = r);
  }
  const others = ids.filter((id) => !views.includes(id));
  const { undo, ...r } = closeMany(layout, view, others, ctx, kind, o);
  ({ layout, view } = r);
  if (o.focus) view = core.focus(view, o.focus, ctx);
  const front = viewInFront(ctx, { layout, view });
  if (!front) return last();
  return {
    ...front,
    undo,
    sent: names.length ? say(x).roleHidden(names.join(", ")) : undefined,
  };
}

/**
 * How a link from `source` opens while the page is open (`openBeside` asks): Single view peeks;
 * an object already on the page is shown where it is; otherwise the opened pane goes after the views, and short
 * of room it opens as a tab of its source, sending views back to the page tabs rather than folding them.
 */
export function opening(x: Snapshot, source: NodeId, ref: ObjectRef, edge?: Edge): PageOpening {
  const { s, m, ctx } = x;
  const page = s.page;
  if (!page) return { instead: refuse("unavailable") };
  const title = x.env.kinds.title(ref);
  if (page.mode === "single")
    return { instead: { ...peekSheet(x, ref, source), msg: say(x).peekSingle(title) } };
  // One object, one pane: a link to what is already on the page goes there (a view, whatever kind shows it).
  const dup = openPaneFor(m, ref);
  if (dup?.role) return { instead: goToView(x, dup.role, source) };
  if (dup) return { instead: showExisting(x, dup.id, say(x).alreadyOpen(m.title(dup.id))) };
  return {
    ...(m.pane(source)?.role
      ? { place: openedPlace(s.layout, placeAfterArrangement(s.layout), edge) }
      : {}),
    asTab(fromSelection) {
      // No room beside: a tab of the source, in the source's slot at its size, shown and focused (the source is behind
      // it now). If even that needs more room, views go back to the page tabs; they never fold into a tab group.
      const t = core.addTab(s.layout, unzoomed(s.view), source, ref, ctx);
      const linked = {
        ...t.layout,
        root: core.tree.map(t.layout.root, (n) =>
          n.id === t.opened && n.type === "pane"
            ? {
                ...n,
                linkedTo: source,
                ...(fromSelection ? core.selectionLink(s.layout, source, ref.kind) : {}),
              }
            : n,
        ),
      };
      const settled = settleViews(
        s.layout,
        { layout: linked, view: t.view },
        [source, t.opened],
        ctx,
      );
      return { ...settled, opened: t.opened };
    },
  };
}

/** What leaving the page for a layout keeps (a preset, `setLayout`, a link to a free layout): the page closes, and the
 *  person's mode and Split view layout stay theirs for next time. */
export function leaving(x: Snapshot): Partial<UiState> {
  return x.s.page ? { page: null, prefs: keep(x) } : {};
}

/** What the page saves for the person when the state went from `prev` to `s`: their mode and Split view layout, opened
 *  panes left out. Undefined when nothing it saves changed. */
export function prefsToSave(s: UiState, prev: UiState, ctx: LayoutContext): PagePrefs | undefined {
  const live = s.page?.mode === "split" && s.layout !== prev.layout;
  if (!live && s.prefs === prev.prefs) return undefined;
  const layout = s.page?.mode === "split" ? s.layout : s.prefs.split;
  return { mode: s.prefs.mode, split: layout ? withoutOpened(layout, ctx) : null };
}
