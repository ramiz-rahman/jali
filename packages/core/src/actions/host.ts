/**
 * What a pane's content can ask of the instance (an adapter's pane hooks and props are built on it): open beside, peek,
 * select and open here as the pane, close it, and report about it. One per pane, and one for the peek sheet, which
 * acts for the pane it came from.
 */
import type { NodeId, ObjectRef } from "../layout/types";
import type { OpenBesideOptions } from "./open";
import type { ActionResult } from "../state/commit/outcome";
import type { PaneReportPatch } from "../state/reports";
import type { JaliStore } from "../state/store";
import { flashPane } from "../dom/focus";
import { sameRef } from "../layout/ops/ref";

/** What a pane's content can ask of the instance. */
export interface PaneHost {
  openBeside(ref: ObjectRef, options?: OpenBesideOptions): ActionResult;
  peek(ref: ObjectRef | null): ActionResult;
  select(ref: ObjectRef | null, opts?: { inResults?: boolean }): ActionResult;
  openHere(ref: ObjectRef): ActionResult;
  dismiss(): void;
  /** One caller's report (the pane hooks): `caller` is the hook call's own id, `seq` its order among the pane's
   *  callers, `null` when it unmounts. The instance merges every caller's (actions/content.ts `reportPane`). */
  report(caller: string, seq: number, patch: PaneReportPatch | null): void;
}

/** What pane `id`'s content can ask. Opening, peeking and selecting are `jali.actions`, so they return its result. */
export function hostFor(store: JaliStore, id: NodeId): PaneHost {
  const { actions } = store,
    app = store.jali.actions;
  return {
    openBeside: (ref, options) => {
      const before = store.jali.model();
      const result = app.openBeside(id, ref, options);
      // A link from the pane's content to an object already open beside it opens nothing: Jali shows that pane and
      // says "Already open". Light the pane up too, so the click visibly lands. Only when it was already showing that
      // object: a detail that follows its list changes what it shows, which is answer enough.
      const was = result.ok && result.pane ? before.pane(result.pane) : undefined;
      if (was && sameRef(was.ref, ref)) flashPane(store.dom, was.id);
      return result;
    },
    peek: (ref) => (ref ? app.peek(id, ref) : app.closePeek()),
    select: (ref, opts) => app.select(id, ref, opts),
    openHere: (ref) => app.openHere(id, ref),
    dismiss: () => void actions.dismiss(id),
    report: (caller, seq, patch) => void actions.reportPane(id, caller, seq, patch),
  };
}

/** The peek sheet has no pane of its own to show something else in. */
const noPlace: ActionResult = { ok: false, reason: "unavailable" };

/** The peek sheet acts for the pane it came from, and has no place of its own to fill, close or report on. */
export function peekHostFor(store: JaliStore): PaneHost {
  const source = () => store.get().peekSource ?? store.get().view.focused ?? "";
  const none = () => {};
  const app = store.jali.actions;
  return {
    openBeside: (ref, options) => app.openBeside(source(), ref, options),
    peek: (ref) => (ref ? app.peek(source(), ref) : app.closePeek()),
    select: (ref) => app.select(source(), ref),
    openHere: () => noPlace,
    dismiss: none,
    report: none,
  };
}
