/**
 * Show an object and bring it into view, for the chrome and ⌘K ("Show the mixer", the credits key). It knows only
 * Jali, so it can move to examples/shared as it is: Markets has the same function (workspace/actions.ts).
 */
import type { Jali, NodeId, ObjectRef } from "jali-layout";

/**
 * Show `ref` and bring it into view, without reshaping the layout:
 *  - the pane that already shows it is focused (one object, one pane);
 *  - else it opens as a tab of a pane of the same kind on screen, in one step;
 *  - else beside `from` (default: the focused pane), focused, so it comes to the front even when Jali folds it.
 */
export function show(jali: Jali, ref: ObjectRef, { from }: { from?: NodeId } = {}) {
  const panes = jali.model().panes;
  const open = jali.model().paneOf(ref);
  if (open) return jali.actions.focus(open.id).pane;
  const sameKind = panes.find((p) => p.ref.kind === ref.kind && p.where === "shown");
  if (sameKind) return jali.actions.addTab(sameKind.id, ref).pane;
  const source = from ?? jali.get().view.focused ?? panes[0]?.id;
  const id = source ? jali.actions.openBeside(source, ref).pane : undefined;
  if (id) jali.actions.focus(id);
  return id;
}
