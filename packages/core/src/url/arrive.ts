import { agreeOnArrival } from "../actions/follow";
import { intoFreeLayout, keptFocus } from "../actions/layout";
import { presetById } from "../env";
import * as core from "../layout/engine";
import type { Layout, ViewState } from "../layout/types";
import type { Outcome, Snapshot } from "../state/commit/outcome";
import { keepOwnParams } from "./link-params";

/** A layout arriving from outside (link, reload, Back): keep focus where it still exists, and fit it to the window.
 *  The lists' selections agree with what their followers show, which stay as the layout has them (`agreeOnArrival`).
 *  `presetId`: the preset the link says the layout came from (a known one); without it the preset stays as it is. */
export function arrive(
  x: Snapshot,
  from: Layout,
  arrived: Partial<ViewState>,
  presetId?: string,
): Outcome {
  const { s, ctx, env } = x;
  // What the address doesn't hold (`appOnly` and `link: false` params) stays on a pane that is still open, or comes
  // from the preset the link names.
  const layout = keepOwnParams(env.kinds.registry(), from, [
    s.layout,
    presetId ? presetById(env, presetId)?.build() : undefined,
  ]);
  const panes = core.tree.panes(layout.root);
  const { history, kept } = keptFocus(s.view, layout);
  const view: ViewState = { focusHistory: history, ...arrived };
  if (kept) view.focused = kept;
  const fitted = core.refit(layout, view, ctx);
  // Focus must land on a pane on screen, as the link shows it — never on one behind a tab (tucked, folded, a stack's
  // inactive tab) or hidden. Fitted without a focus when nothing is kept, so a reload at the same size shows what the
  // link's writer saw.
  const resolved = core.resolve(fitted, view, ctx);
  const box = view.focused ? core.boxFor(resolved, view.focused) : undefined;
  if (!box || box.hidden) {
    const shown =
      (box?.stackId && resolved.panes.find((b) => b.stackId === box.stackId && !b.hidden)?.id) ||
      history.find((id) => {
        const b = core.boxFor(resolved, id);
        return !!b && !b.hidden;
      }) ||
      resolved.panes.find((b) => !b.hidden)?.id ||
      panes[0]?.id;
    if (shown) {
      view.focused = shown;
      view.focusHistory = [shown, ...history.filter((id) => id !== shown)];
    } else {
      delete view.focused;
    }
  }
  // The lists' selections agree with the followers the layout brings (or start on them); the layout stays as it came.
  const selection = agreeOnArrival(env, layout, s.selection, s.selectionOf);
  const patch = {
    ...(presetId ? { presetId } : {}),
    ...(selection !== s.selection ? { selection } : {}),
  };
  return intoFreeLayout(x, {
    op: "arrive",
    layout: fitted,
    view,
    patch: Object.keys(patch).length ? patch : undefined,
  });
}
