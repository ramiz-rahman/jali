/**
 * Linked selection in a detail's header (actions/follow.ts): the Following / Kept toggle, and a note when the list's filter no
 * longer shows the item the detail follows.
 */
import { followStatus, own, sameRef, type FollowState } from "@jali/core/adapter";
import type { Messages, PaneNode } from "@jali/core";
import { useJaliIcons } from "../icons/context";
import { useStore } from "../state/context";
import { useModelValue, useUi } from "../state/select";
import { ICON } from "../icons/sized";

/** Pane `node`'s following (core's followStatus), re-rendering when its list's selection changes. */
function useFollow(node: PaneNode) {
  const store = useStore();
  const sel = useUi((s) =>
    node.follows && node.linkedTo ? own(s.selection, node.linkedTo) : undefined,
  );
  return followStatus(store.env, node, sel);
}

/** The toggle's visible word, its name and its hint, for the state. */
function followWords(
  t: Messages["pane"],
  state: FollowState,
  list: string,
  unshown: string | undefined,
) {
  return {
    kept: { word: t.kept, name: t.kept, hint: t.keptTip(list) },
    plain: { word: "", name: t.plainName(list), hint: t.plainTip(list) },
    idle: { word: t.holding, name: t.holdingName(list), hint: t.idleTip(list, unshown ?? "") },
    following: { word: t.following, name: t.followingName(list), hint: t.followingTip(list) },
  }[state];
}

/** A plain link is the icon alone, and so is following in a compact header. */
const showsWord = (state: FollowState, compact: boolean | undefined) =>
  !(state === "plain" || (compact && state === "following"));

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
  const t = useStore().messages.pane;
  // Its list's name only: another pane's title never re-renders the toggle.
  const list = useModelValue((m) => (node.linkedTo ? m.title(node.linkedTo) : ""));
  const { state, unshown } = useFollow(node);
  if (!node.linkedTo)
    return node.kept ? <span className="jali-badge jali-kept-badge">{t.kept}</span> : null;
  const said = followWords(t, state, list, unshown);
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
      {showsWord(state, compact) ? (
        <span className="jali-follow-label" aria-hidden>
          {said.word}
        </span>
      ) : null}
    </button>
  );
}

/**
 * "Not in the current results of orders": the detail still shows the list's selection, or its kind's view of it (a
 * packet's bytes), which a filter removed.
 */
export function NotInResults({ node }: { node: PaneNode }) {
  const store = useStore();
  const { shows, inResults } = useFollow(node);
  // The list's name as it is now: a list that renames itself (useTitle) renames it here too.
  const list = useModelValue((m) => (node.linkedTo ? m.title(node.linkedTo) : ""));
  const out = !!shows && !inResults && sameRef(shows, node.ref);
  if (!out || !node.linkedTo) return null;
  return (
    <p className="jali-pane-note" role="note">
      {store.messages.announcements.notInResults(list)}
    </p>
  );
}
