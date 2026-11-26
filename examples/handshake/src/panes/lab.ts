/**
 * The lab beside a source pane: the panes linked to it that follow its selection. A lesson, the packet list and the
 * Scans pane each select something, and what shows it is whichever follower Jali says can (each kind's `follow`),
 * so no pane keeps its own list of which kinds show what. When nothing on screen can show it, the person is put in
 * front of it anyway, because a source that silently does nothing is worse than one that opens a pane.
 */
import { useCallback } from "react";
import type { Jali, JaliModel, NodeId, ObjectRef } from "jali-layout";
import { storeOf } from "jali-layout/adapter";
import { useJali, useJaliModel, type PaneProps } from "jali-layout/react";

/**
 * The kinds' own rules: which kind follows what (`follow`), what a list selects (`selects`), a ref's title. They are
 * the engine's kind registry, which Jali's read API leaves behind `jali-layout/adapter`.
 */
export const kindsOf = (jali: Jali) => storeOf(jali).env.kinds;

/** The panes linked to `source` that follow its selection. */
const followersOf = (model: JaliModel, source: NodeId) =>
  model.panes.filter((p) => p.linkedTo === source && p.follows);

/** Whether a pane of `kind` shows `ref` when its source selects it: its own kind, or its `follow` reads it. */
export const shows = (jali: Jali, kind: string, ref: ObjectRef) =>
  kindsOf(jali).follow(kind, ref) !== undefined;

/**
 * The lab's place: the pane a step's tool takes when nothing in the lab can show it, and what it holds the rest of
 * the time. In the course it is the packet pane (workspace/presets.ts gives it this id): a Wi-Fi or connection step shows its
 * tool there, in place, instead of in a fourth column that squeezes the lesson, and a packet step puts the packet
 * back. A source without it (a lesson opened beside the course) opens its tools beside itself.
 */
export const LAB_PLACE = { id: "packet", kind: "packet" } as const;

/** A follower as the lab reads it: which pane, of what kind, and whether it is on screen. */
interface Follower {
  id: NodeId;
  kind: string;
  shown: boolean;
}

const sameFollowers = (a: readonly Follower[], b: readonly Follower[]) =>
  a.length === b.length &&
  a.every((f, i) => f.id === b[i]?.id && f.kind === b[i]?.kind && f.shown === b[i]?.shown);

/** Where a source's `ref` is shown, or will be: on screen already, behind a tab or a fold, in the lab's place, beside. */
type Plan =
  | { to: "shown" }
  | { to: "front"; pane: NodeId }
  | { to: "place"; pane: NodeId; ref: ObjectRef }
  | { to: "beside" };

function planFor(jali: Jali, followers: readonly Follower[], ref: ObjectRef): Plan {
  const place = followers.find((f) => f.id === LAB_PLACE.id);
  // A ref the place's own kind shows (a packet) is the place's to show, even where a tab below could show it too.
  const home = place ? kindsOf(jali).follow(LAB_PLACE.kind, ref) : undefined;
  const can = (home ? [place!] : followers).find((f) => shows(jali, f.kind, ref));
  if (can) return can.shown ? { to: "shown" } : { to: "front", pane: can.id };
  return place ? { to: "place", pane: place.id, ref: home ?? ref } : { to: "beside" };
}

/**
 * For a source pane: whether the lab shows a ref (`showing`), and `show`, which selects it and puts it in front:
 * brought forward from behind a tab, in the lab's place, or beside the source when it has no place.
 */
export function useLab({
  node,
  select,
  openBeside,
}: Pick<PaneProps, "node" | "select" | "openBeside">) {
  const jali = useJali();
  // Re-rendered only when a follower comes, goes, changes kind or comes into view.
  const followers = useJaliModel(
    (m) =>
      followersOf(m, node.id).map((p): Follower => ({
        id: p.id,
        kind: p.ref.kind,
        shown: p.where === "shown",
      })),
    sameFollowers,
  );
  const showing = useCallback(
    (ref: ObjectRef) => planFor(jali, followers, ref).to === "shown",
    [jali, followers],
  );
  const show = useCallback(
    (ref: ObjectRef) => {
      select(ref);
      const plan = planFor(jali, followers, ref);
      if (plan.to === "front") jali.actions.focus(plan.pane);
      else if (plan.to === "place") jali.actions.openHere(plan.pane, plan.ref);
      else if (plan.to === "beside") openBeside(ref);
    },
    [jali, followers, select, openBeside],
  );
  return { showing, show };
}

export type Lab = ReturnType<typeof useLab>;

/**
 * Open `ref` from a source as a detail that follows it. If the source already has a follower of that kind, it shows
 * the selection already: bring it to the front if it is folded away. Otherwise open it beside the source.
 */
export function openFollower(jali: Jali, source: NodeId, ref: ObjectRef) {
  const model = jali.model();
  const follower = followersOf(model, source).find((p) => p.ref.kind === ref.kind);
  if (!follower) return jali.actions.openBeside(source, ref);
  if (follower.where !== "shown") jali.actions.focus(follower.id);
  return undefined;
}

/**
 * Select `ref` where it moves the most: on this pane's source when the source is a list of that kind (a ladder
 * following the packet list moves the list's cursor, and everything following the list moves with it), else on
 * this pane, for panes that follow it.
 */
export function selectUpstream(
  jali: Jali,
  { node, select }: Pick<PaneProps, "node" | "select">,
  ref: ObjectRef,
) {
  const source = node.linkedTo ? jali.model().pane(node.linkedTo) : undefined;
  if (source && kindsOf(jali).get(source.ref.kind)?.selects === ref.kind)
    jali.actions.select(source.id, ref);
  else select(ref);
}
