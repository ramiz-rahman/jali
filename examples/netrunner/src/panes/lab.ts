/**
 * The lab beside a source pane: the panes linked to it that follow its selection. A lesson, the packet list and the
 * ladder each select something, and every one of them asks this one router where it shows: whichever follower Jali
 * says can show it (each kind's `follow`, read through kind-rules.ts), so no pane keeps its own list of which kinds
 * show what. When nothing on screen can show it, the person is put in front of it anyway, because a source that
 * silently does nothing is worse than one that opens a pane.
 */
import { useCallback, useMemo } from "react";
import type { NodeId, ObjectRef, PaneOf } from "jali-layout";
import { useFollowers, useJali, type PaneProps } from "jali-layout/react";
import { kindRules, type KindRules } from "./kind-rules";
import { packet } from "./packet";

/**
 * The lab's place: the pane a step's tool takes when nothing in the lab can show it, and what it holds the rest of
 * the time. In the course it is the packet pane (workspace/presets.ts gives it this id): a Wi-Fi or connection step shows its
 * tool there, in place, instead of in a fourth column that squeezes the lesson, and a packet step puts the packet
 * back. A source without it (a lesson opened beside the course) opens its tools beside itself.
 */
export const LAB_PLACE = { id: "packet", kind: packet.kind } as const;

/**
 * How a source puts its selection in front of the person:
 *  - `"show"` (a lesson's step): on screen, a follower brought forward, the lab's place, or a pane beside;
 *  - `"quiet"` (the packet list's pick): only when nothing following it is on screen, by bringing forward its
 *    follower of the ref's own kind (a phone shows one pane: the pick goes on to the dissection). Beside the list,
 *    the panes following it show the pick already, and a maximised list stays as it is.
 */
export type Policy = "show" | "quiet";

/** Where a source's `ref` is shown, or will be: on screen already, behind a tab or a fold, in the lab's place, beside;
 *  or, quietly, nowhere new. */
export type Plan =
  | { to: "shown" }
  | { to: "front"; pane: NodeId }
  | { to: "place"; pane: NodeId; ref: ObjectRef }
  | { to: "beside" }
  | { to: "stay" };

/** Whether a pane of `kind` shows `ref` when its source selects it: its own kind, or its `follow` reads it. */
const shows = (rules: KindRules, kind: string, ref: ObjectRef) =>
  rules.follow(kind, ref) !== undefined;

export function planFor(
  rules: KindRules,
  followers: readonly PaneOf[],
  ref: ObjectRef,
  policy: Policy = "show",
): Plan {
  if (policy === "quiet") {
    if (followers.some((f) => f.where === "shown")) return { to: "stay" };
    const own = followers.find((f) => f.ref.kind === ref.kind);
    const away = own && own.where !== "shown" && own.where !== "hidden";
    return away ? { to: "front", pane: own.id } : { to: "stay" };
  }
  const place = followers.find((f) => f.id === LAB_PLACE.id);
  // A ref the place's own kind shows (a packet) is the place's to show, even where a tab below could show it too.
  const home = place ? rules.follow(LAB_PLACE.kind, ref) : undefined;
  const can = (home ? [place!] : followers).find((f) => shows(rules, f.ref.kind, ref));
  if (can) return can.where === "shown" ? { to: "shown" } : { to: "front", pane: can.id };
  return place ? { to: "place", pane: place.id, ref: home ?? ref } : { to: "beside" };
}

/**
 * For a source pane, its lab:
 *  - `showing(ref)`: a follower on screen shows it;
 *  - `show(ref, policy)`: select it, then put it in front as `policy` says;
 *  - `open(ref)`: a follower of `ref`'s kind shows the selection already, so bring it to the front if it is folded
 *    away; with none, open `ref` beside the source;
 *  - `selectUpstream(ref)`: select it where it moves the most: on this pane's source when the source is a list of
 *    that kind (a ladder following the packet list moves the list's cursor, and everything following the list moves
 *    with it), else on this pane, for panes that follow it.
 */
export function useLab({
  node,
  select,
  openBeside,
}: Pick<PaneProps, "node" | "select" | "openBeside">) {
  const jali = useJali();
  const rules = useMemo(() => kindRules(jali), [jali]);
  const followers = useFollowers(node.id);
  const showing = useCallback(
    (ref: ObjectRef) => planFor(rules, followers, ref).to === "shown",
    [rules, followers],
  );
  const show = useCallback(
    (ref: ObjectRef, policy: Policy = "show") => {
      select(ref);
      const plan = planFor(rules, followers, ref, policy);
      if (plan.to === "front") jali.actions.focus(plan.pane);
      else if (plan.to === "place") jali.actions.openHere(plan.pane, plan.ref);
      else if (plan.to === "beside") openBeside(ref);
    },
    [jali, rules, followers, select, openBeside],
  );
  const open = useCallback(
    (ref: ObjectRef) => {
      const follower = followers.find((p) => p.ref.kind === ref.kind);
      // Jali's own openBeside, as a ⌘K command opens it: a new pane, focus staying on the source.
      if (!follower) jali.actions.openBeside(node.id, ref);
      else if (follower.where !== "shown") jali.actions.focus(follower.id);
    },
    [jali, followers, node.id],
  );
  const selectUpstream = useCallback(
    (ref: ObjectRef) => {
      const source = node.linkedTo ? jali.model().pane(node.linkedTo) : undefined;
      if (source && rules.selects(source.ref.kind) === ref.kind)
        jali.actions.select(source.id, ref);
      else select(ref);
    },
    [jali, rules, node.linkedTo, select],
  );
  return { showing, show, open, selectUpstream };
}

export type Lab = ReturnType<typeof useLab>;
