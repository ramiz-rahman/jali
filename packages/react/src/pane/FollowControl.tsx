import { own } from "@jali/core/adapter";
/**
 * Linked selection in a detail's header (actions/follow.ts): the Following / Kept toggle, and a note when the list's filter no
 * longer shows the item the detail follows.
 */

import type { ObjectRef, PaneNode } from "@jali/core";
import { useJaliIcons } from "../icons/context";
import { sameRef } from "@jali/core/adapter";
import { useMessages, useStore, useUi } from "../state/react";
import { ICON } from "../icons/sized";

/**
 * A following pane's list's selection, and what the pane shows for it (actions/follow.ts): its kind's `follow` of it,
 * so a pane of another kind counts too (a packet's bytes follow the packet list). `shows` is undefined when the pane
 * can't show what is selected, and keeps what it has. Undefined when the pane doesn't follow, or nothing is selected.
 */
function useFollowed(
  node: PaneNode,
): { selected: ObjectRef; shows?: ObjectRef; inResults: boolean } | undefined {
  const store = useStore();
  const sel = useUi((s) =>
    node.follows && node.linkedTo ? own(s.selection, node.linkedTo) : undefined,
  );
  if (!sel) return undefined;
  return {
    selected: sel.ref,
    shows: store.env.kinds.follow(node.ref.kind, sel.ref),
    inResults: sel.inResults,
  };
}

/**
 * One toggle on any linked pane, naming what the pane does now: **Following** (it changes with its list's selection),
 * **Holding** (it follows, but its list has selected something it can't show, so it keeps what it has until the list
 * selects something it can), or **Kept** (it stays; the next link opens beside). A plain link, which the next link
 * from its source replaces, is the icon alone: it doesn't follow, so it doesn't say Following beside a pane that does.
 * A click keeps it, or lets it follow again. Its name starts with its visible word (WCAG 2.5.3), and
 * its description says what a click will do; since the name changes with the state, it isn't also `aria-pressed`
 * (APG: a toggle's name stays put).
 *
 * `compact`, in a header of tabs: following, which is what a tab of followers usually does, is the icon alone, so the
 * tabs keep their room; Holding and Kept, the states that need reading, keep their word.
 */
export function FollowControl({ node, compact }: { node: PaneNode; compact?: boolean }) {
  const icon = useJaliIcons();
  const store = useStore();
  const t = useMessages().pane;
  const list = useUi(() => (node.linkedTo ? store.model().title(node.linkedTo) : ""));
  const followed = useFollowed(node);
  if (!node.linkedTo)
    return node.kept ? <span className="jali-badge jali-kept-badge">{t.kept}</span> : null;
  // The title of what its list has selected, when this following pane can't show it.
  const unshown =
    !node.kept && node.follows && followed && !followed.shows
      ? store.env.kinds.title(followed.selected)
      : undefined;
  const state = node.kept
    ? "kept"
    : !node.follows
      ? "plain"
      : unshown !== undefined
        ? "idle"
        : "following";
  const said = {
    kept: { word: t.kept, name: t.kept, hint: t.keptTip(list) },
    plain: { word: "", name: t.plainName(list), hint: t.plainTip(list) },
    idle: { word: t.holding, name: t.holdingName(list), hint: t.idleTip(list, unshown ?? "") },
    following: { word: t.following, name: t.followingName(list), hint: t.followingTip(list) },
  }[state];
  return (
    <button
      type="button"
      className="jali-follow-toggle"
      data-follow={state}
      aria-label={said.name}
      aria-description={said.hint}
      title={said.hint}
      onClick={() => store.actions.setKept(node.id, state !== "kept")}
    >
      {state === "kept" ? (
        <icon.keep {...ICON.headerSmall} aria-hidden />
      ) : (
        <icon.follow {...ICON.headerSmall} aria-hidden />
      )}
      {state === "plain" || (compact && state === "following") ? null : (
        <span className="jali-follow-label" aria-hidden>
          {said.word}
        </span>
      )}
    </button>
  );
}

/**
 * "Not in the current results of orders": the detail still shows the list's selection, or its kind's view of it (a
 * packet's bytes), which a filter removed.
 */
export function NotInResults({ node }: { node: PaneNode }) {
  const store = useStore();
  const followed = useFollowed(node);
  const out = !!followed?.shows && !followed.inResults && sameRef(followed.shows, node.ref);
  if (!out || !node.linkedTo) return null;
  return (
    <p className="jali-pane-note" role="note">
      {store.messages.announcements.notInResults(store.model().title(node.linkedTo))}
    </p>
  );
}
