/**
 * What a linked pane's header says of following (actions/follow.ts): kept, a plain link, holding what it has, or
 * following its list's selection. Pure: an adapter draws the toggle, in the messages' words.
 */
import type { ObjectRef, PaneNode } from "../layout/types";
import type { Env } from "../env";
import type { UiState } from "../state/types";

/** What a linked pane does now: `"kept"` (it stays; the next link opens beside), `"plain"` (a link the next one from
 *  its source replaces), `"idle"` (it follows, but can't show what its list selected, so it holds what it has), or
 *  `"following"`. */
export type FollowState = "kept" | "plain" | "idle" | "following";

export interface FollowStatus {
  state: FollowState;
  /** Its list's selection, while it follows one. */
  selected?: ObjectRef;
  /** What it shows for that selection: its kind's `follow` of it (a packet's bytes follow the packet list). Undefined
   *  when it can't show it. */
  shows?: ObjectRef | undefined;
  /** The selection is in its list's current results. */
  inResults: boolean;
  /** The title of what its list selected, while it is holding (`"idle"`). */
  unshown?: string;
}

/** Pane `node`'s following, with its list's selection `sel` (`s.selection` of the pane it is linked to). */
export function followStatus(
  env: Pick<Env, "kinds">,
  node: PaneNode,
  sel: UiState["selection"][string] | undefined,
): FollowStatus {
  const followed = node.follows && node.linkedTo && sel ? sel : undefined;
  const shows = followed ? env.kinds.follow(node.ref.kind, followed.ref) : undefined;
  const unshown = !node.kept && followed && !shows ? env.kinds.title(followed.ref) : undefined;
  const state: FollowState = node.kept
    ? "kept"
    : !node.follows
      ? "plain"
      : unshown !== undefined
        ? "idle"
        : "following";
  return {
    state,
    inResults: followed?.inResults ?? true,
    ...(followed ? { selected: followed.ref, shows } : {}),
    ...(unshown !== undefined ? { unshown } : {}),
  };
}
