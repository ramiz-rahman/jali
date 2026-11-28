/**
 * The examples' own moves on a workspace, beside Jali's actions: which pane follows a list, opening a detail that
 * follows it, and showing an object without reshaping the layout. Studio, Markets and Data Studio each wrote these.
 */
import type { Jali, NodeId, ObjectRef, PaneOf } from "jali-layout";

/** The pane following `list`, of `kind` when one is named. */
export function followerOf(jali: Jali, list: NodeId, kind?: string): PaneOf | undefined {
  return jali
    .model()
    .panes.find((p) => p.linkedTo === list && p.follows && (!kind || p.ref.kind === kind));
}

/**
 * Open `ref` from `list` as a detail that follows it: a chart for a query's result, a segment for a transcript line.
 * If the list already has a following detail of that kind, that one is shown (it shows `ref` once the list's selection
 * rests), brought to the front if it was folded, since the person asked to open it. Otherwise a new one opens beside
 * the list. Returns the pane.
 */
export function openFollowing(jali: Jali, list: NodeId, ref: ObjectRef): NodeId | undefined {
  const { id, where } = followerOf(jali, list, ref.kind) ?? {};
  if (id === undefined) return jali.actions.openBeside(list, ref).pane;
  if (where !== "shown") jali.actions.focus(id);
  return id;
}

/** The pane `ref` would join as a tab: a shown pane of its kind, else `tabWith` while it is open. */
function tabTarget(jali: Jali, kind: string, tabWith: NodeId | undefined): NodeId | undefined {
  const m = jali.model();
  const shown = m.panes.find((p) => p.ref.kind === kind && p.where === "shown");
  if (shown) return shown.id;
  return tabWith !== undefined && m.pane(tabWith) ? tabWith : undefined;
}

/**
 * Show `ref` and bring it into view, without reshaping the layout:
 *  - the pane that already shows it is focused, which brings it to the front (one object, one pane);
 *  - else it opens as a tab of a shown pane of the same kind, or of `tabWith`, in one step (one history entry,
 *    nothing folds on the way);
 *  - else beside `from` (default: the focused pane), focused, so it comes to the front even when Jali folds it.
 */
export function show(
  jali: Jali,
  ref: ObjectRef,
  { from, tabWith }: { from?: NodeId | undefined; tabWith?: NodeId | undefined } = {},
): NodeId | undefined {
  const { actions } = jali;
  const open = jali.model().paneOf(ref);
  if (open) return actions.focus(open.id).pane;
  const into = tabTarget(jali, ref.kind, tabWith);
  if (into !== undefined) return actions.addTab(into, ref).pane;
  const beside = from ?? jali.get().view.focused ?? jali.model().panes[0]?.id;
  if (beside === undefined) return undefined;
  const opened = actions.openBeside(beside, ref).pane;
  if (opened !== undefined) actions.focus(opened);
  return opened;
}
