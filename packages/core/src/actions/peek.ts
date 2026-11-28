import * as core from "../layout/engine";
import type { NodeId, ObjectRef } from "../layout/types";
import { refuse, type Outcome, type Snapshot } from "../state/apply";
import { say } from "../state/messages";
import { openBeside } from "./open";
import { peekSheet } from "./peek-sheet";
import { FOLLOW_MS, follow, followerOnScreen, followLater, sameRef } from "./follow";
import { own } from "../own";
import type { Step } from "./step";

/** Close the peek sheet. */
export const closePeek: Step<[]> = {
  check: ({ s }) => (s.view.peek ? undefined : refuse("nothing-to-do")),
  run: (x) => peekSheet(x, null),
};

/**
 * Open (or move) the peek sheet; `null` closes it. It acts for the pane it came from. When that pane's following
 * detail of the same kind is on screen, the detail shows `ref` instead: peek and the detail would answer the same
 * question twice. With no detail, or none with room on screen, the sheet opens.
 */
export function peek(x: Snapshot, ref: ObjectRef | null, source?: NodeId): Outcome {
  if (ref && source && followerOnScreen(x, source, ref.kind))
    return [
      { op: "select", defer: followLater(source, null) },
      (y: Snapshot) => follow(y, source, ref),
    ];
  return peekSheet(x, ref, source);
}

/** The pane a peek acts for: the one it came from, else the focused one. */
const peekSource = ({ s }: Snapshot) => s.peekSource ?? s.view.focused;

/** Keep: close the peek, then open its object beside the pane it came from, which must allow `open`. A curated page
 *  in Single view has no layout to open it in: there, a link peeks. */
export const openPeekBeside: Step<[]> = {
  check: (x) =>
    !x.s.view.peek || !peekSource(x)
      ? refuse("nothing-to-do")
      : x.s.page?.mode === "single"
        ? refuse("single-view", say(x).singleNoLayout)
        : undefined,
  control: (x) => [["open", peekSource(x)]],
  run(x) {
    const ref = x.s.view.peek!,
      source = peekSource(x)!;
    return [peek(x, null), (y: Snapshot) => openBeside(y, source, ref)];
  },
};

/**
 * The pane's selection moved. An open peek from that pane follows it at once (Linear); its following detail follows
 * once the selection rests (actions/follow.ts). `inResults: false`: the list's filter no longer shows `ref`, and the
 * detail keeps showing it with a note. `null`: no item is selected; the detail keeps what it shows.
 */
export function select(
  { s }: Snapshot,
  source: NodeId,
  ref: ObjectRef | null,
  opts: { inResults?: boolean } = {},
): Outcome {
  if (!ref) return unselect(s, source);
  const inResults = opts.inResults ?? true,
    prev = own(s.selection, source);
  const moved = !prev || !sameRef(prev.ref, ref);
  const patch =
    moved || prev.inResults !== inResults
      ? { selection: { ...s.selection, [source]: { ref, inResults } } }
      : undefined;
  const peekFollows = s.view.peek && s.peekSource === source && !sameRef(s.view.peek, ref);
  if (!patch && !peekFollows) return null;
  return {
    op: "select",
    ...(peekFollows ? { view: { ...s.view, peek: ref } } : {}),
    ...(patch ? { patch } : {}),
    ...(moved ? followAfter(s, source, ref, !!prev) : {}),
  };
}

/** No item is selected in `source`: its followers keep what they show. */
function unselect(s: Snapshot["s"], source: NodeId): Outcome {
  if (!Object.hasOwn(s.selection, source)) return null;
  const { [source]: _gone, ...selection } = s.selection;
  return { op: "select", patch: { selection }, defer: followLater(source, null) };
}

/**
 * Any follower: a later selection also replaces a follow still waiting for an earlier one. A list's first selection
 * (none before it, or none since it showed another object: follow drops it) follows at once; moves after it wait
 * until the selection rests, so holding J doesn't follow every row.
 */
function followAfter(s: Snapshot["s"], source: NodeId, ref: ObjectRef, hadOne: boolean) {
  if (!core.followers(s.layout, source).length) return {};
  return { defer: followLater(source, ref, hadOne ? FOLLOW_MS : 0) };
}
