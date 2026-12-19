import * as core from "../layout/engine";
import type { Edge, NodeId, ViewState } from "../layout/types";
import { refuse, type Change, type Outcome, type Snapshot } from "../state/commit/outcome";
import { layoutNeeded, type Step } from "./step";
import { say } from "../state/messages";
import { reveal } from "./tuck";

/** Focus moving to a dock beside a maximised layout pane leaves that pane maximised (#125): `core.focus` moves the
 *  maximise to whichever pane is focused. Between docks it still moves, at any width (a phone shows no maximise). */
const keepsZoom = ({ s, env }: Snapshot, to: NodeId | undefined) =>
  !!s.view.zoomed && !!env.docks?.pane(to) && !env.docks?.pane(s.view.zoomed);

function focusPane(x: Snapshot, id: NodeId, show: boolean): Change | null {
  const { s, ctx } = x;
  if (s.view.focused === id && s.view.focusHistory[0] === id) return null;
  const view = core.focus(s.view, id, ctx);
  if (show) return focusMoved(x, view);
  return { op: "focus", view: keepsZoom(x, id) ? { ...view, zoomed: s.view.zoomed } : view };
}

export const focus = (x: Snapshot, id: NodeId) => focusPane(x, id, false);

/**
 * `jali.actions.focus`: focus a pane and show it. A pane behind a tab (folded, tucked or a tab of a group) has its tab
 * chosen, a swap: nothing else moves (reveal). While another pane is maximised, this one is maximised instead, as the
 * focus keys do.
 */
export function focusShown(x: Snapshot, id: NodeId): Change | null {
  const box = core.boxFor(x.m.resolved, id);
  if (box?.hidden && box.stackId) return reveal(x, id);
  return focusPane(x, id, true);
}

/** A pane that is in the layout but has no place on screen (hidden: no slot, no tab). */
const offScreen = (m: Snapshot["m"], id: NodeId) => core.boxFor(m.resolved, id)?.hidden === "off";

/** A focus key moved focus. While zoomed, focus keys switch which pane is zoomed (herdr), to a pane on screen. */
function focusMoved(x: Snapshot, view: ViewState): Change {
  const { s, m } = x;
  if (keepsZoom(x, view.focused)) return { op: "focus", view: { ...view, zoomed: s.view.zoomed } };
  if (
    s.view.zoomed &&
    view.focused &&
    view.focused !== s.view.zoomed &&
    !offScreen(m, view.focused)
  ) {
    return {
      op: "zoom",
      view: { ...view, zoomed: view.focused },
      msg: say(m).maximised(m.title(view.focused)),
    };
  }
  return { op: "focus", view };
}

const moved = (x: Snapshot, view: ViewState | null) => (view ? focusMoved(x, view) : null);

/** Use unzoomed slots so maximising a pane does not take its neighbours out of the cycle. */
function waiting({ m, s }: Snapshot) {
  const pending: NodeId[] = [];
  const errors: NodeId[] = [];
  for (const { id, hidden } of m.flat.panes) {
    if (hidden === "off") continue;
    if (s.activity[id] === "needs-you") pending.push(id);
    if (s.activity[id] === "error") errors.push(id);
  }
  return pending.concat(errors);
}
export const focusNext: Step<[{ activity: "needs-you" }]> = {
  check: (x) => (waiting(x).length ? undefined : refuse("nothing-to-do")),
  run(x) {
    const list = waiting(x);
    const id = list[(list.indexOf(x.s.view.focused ?? "") + 1) % list.length]!;
    const change = focusShown(x, id);
    return {
      ...(change ?? { op: "patch" as const }),
      msg: say(x).needsYou(list.length, x.m.title(id)),
      focusDom: id,
      result: id,
    };
  },
};

export const focusCycle = (x: Snapshot, delta: 1 | -1) =>
  moved(x, x.env.docks?.cycle(x, delta) ?? core.focusCycle(x.s.view, x.m.flat, delta, x.ctx));
/** A focus key (⌘K "Focus pane to the left", Alt+arrows): from the focused pane, so there must be one. */
export const focusDirection: Step<[Edge]> = {
  check: ({ s }) => (s.view.focused ? undefined : refuse("unavailable")),
  run: (x, dir) =>
    moved(x, x.env.docks?.dir(x, dir) ?? core.focusDirection(x.s.view, x.m.flat, dir, x.ctx)),
};
/** "Focus pane 1–9" (palette): the nth pane on screen, reading order. */
export function focusIndex(x: Snapshot, n: number): Outcome {
  const id = x.m.flatVisible[n - 1];
  return id ? focusMoved(x, core.focus(x.s.view, id, x.ctx)) : null;
}
export const focusOrder = ({ env, s, m }: Snapshot) =>
  env.docks?.order(s, env, m.flatVisible) ?? m.flatVisible;

/** F6 out of the shelf or a host region: the first (or last) pane on screen, moving DOM focus back into it. */
export function focusEnd(x: Snapshot, last: boolean): Outcome {
  const list = focusOrder(x);
  const id = last ? list.at(-1) : list[0];
  return id ? { ...focusMoved(x, core.focus(x.s.view, id, x.ctx)), focusDom: id } : null;
}

/** Check whether `id` (a dock or a layout pane) can enter maximise / full screen (`missing` says which refusal). */
function checkTarget(x: Snapshot, id: NodeId | undefined, missing: "nothing-to-do" | "not-found") {
  const dockCheck = x.env.docks?.zoom(x, id);
  if (dockCheck !== undefined) return dockCheck ?? undefined;
  return layoutNeeded(x) ?? (!id || !x.m.pane(id) ? refuse(missing) : undefined);
}

/**
 * Maximise pane `id` (default: the focused one), or restore it. Every surface that offers it (the header, the tab menu,
 * ⌘K) asks this step's check. Restoring is always possible; maximising needs another pane, a pane on screen, a layout
 * (not a page's Single view) and the app's `allow`.
 */
export const toggleZoom: Step<[NodeId?]> = {
  check(x, id = x.s.view.focused) {
    const { s, m } = x;
    const stop = checkTarget(x, id, "nothing-to-do");
    if (stop || s.view.zoomed === id || x.env.docks?.pane(id)) return stop;
    if (m.panes.length <= 1 && !s.view.zoomed) return refuse("nothing-to-do");
    return offScreen(m, id!) ? refuse("blocked", say(m).notOnScreen(m.title(id))) : undefined;
  },
  // Restoring is a way out: whatever `allow` says now.
  control: ({ s }, id = s.view.focused) => (s.view.zoomed === id ? [] : [["maximise", id]]),
  run(x, id = x.s.view.focused!) {
    const { s, m, ctx } = x;
    // Maximised unless it is now: another pane maximised meanwhile makes this one the maximised pane, never restores
    // (focus alone would carry the zoom over to it first, and the toggle then undo it).
    const focused = core.focus(core.tree.unzoom(s.view), id, ctx);
    const view = s.view.zoomed === id ? focused : { ...focused, zoomed: id };
    return {
      op: "zoom",
      view,
      msg: view.zoomed ? say(m).maximised(m.title(id)) : say(m).restored(m.title(id)),
      // Leaving maximise leaves full screen too: full screen is a maximised pane on the whole screen.
      ...(s.fullScreen ? { patch: { fullScreen: undefined } } : {}),
    };
  },
};

/** What putting pane `id` on the whole screen needs: a layout (not a page's Single view) and the pane on screen. */
function canEnter(x: Snapshot, id: NodeId | undefined) {
  const stop = checkTarget(x, id, "not-found");
  if (stop || x.env.docks?.pane(id)) return stop;
  return offScreen(x.m, id!) ? refuse("blocked", say(x.m).notOnScreen(x.m.title(id))) : undefined;
}

/**
 * Full screen: the pane maximised, and the page on the whole screen (the adapter asks the browser), so the pane covers
 * the display. Again, or Escape, or leaving the browser's full screen, puts it back as it was. Leaving is always
 * possible; entering needs a pane on screen, a layout (not a page's Single view) and the app's `allow`.
 */
export const toggleFullScreen: Step<[NodeId?]> = {
  check: (x, id = x.s.view.focused) => (x.s.fullScreen ? undefined : canEnter(x, id)),
  control: ({ s }, id = s.view.focused) => (s.fullScreen ? [] : [["fullScreen", id]]),
  run(x, id = x.s.view.focused!) {
    const { s, m, ctx } = x;
    if (s.fullScreen) {
      const was = s.fullScreen;
      const view = s.view.zoomed === was ? core.tree.unzoom(s.view) : s.view;
      return {
        op: "zoom",
        view,
        patch: { fullScreen: undefined },
        msg: say(m).fullScreenOff(m.title(was)),
      };
    }
    const focused = core.focus(s.view, id, ctx);
    const isDock = !!x.env.docks?.pane(id);
    const view =
      (m.panes.length > 1 || isDock) && focused.zoomed !== id
        ? core.toggleZoom(focused, id, ctx)
        : focused;
    return { op: "zoom", view, patch: { fullScreen: id }, msg: say(m).fullScreen(m.title(id)) };
  },
};

/**
 * A menu's Maximise or Restore, Full screen or Exit full screen: pane `id` set to what the menu showed (`on`), whatever
 * another pane is now. Maximise A while B is maximised maximises A; Restore A once A isn't maximised does nothing.
 */
export const setZoom: Step<[NodeId, boolean]> = {
  check: (x, id, on) =>
    (x.s.view.zoomed === id) === on ? refuse("nothing-to-do") : toggleZoom.check!(x, id),
  control: (x, id, on) => (on ? [["maximise", id]] : []),
  run: (x, id) => toggleZoom.run(x, id),
};

/** See `setZoom`: another pane on the whole screen leaves it first. */
export const setFullScreen: Step<[NodeId, boolean]> = {
  check: (x, id, on) =>
    (x.s.fullScreen === id) === on ? refuse("nothing-to-do") : on ? canEnter(x, id) : undefined,
  control: (x, id, on) => (on ? [["fullScreen", id]] : []),
  run: (x, id, on) =>
    on && x.s.fullScreen
      ? [toggleFullScreen.run(x), (y: Snapshot) => toggleFullScreen.run(y, id)]
      : toggleFullScreen.run(x, id),
};
