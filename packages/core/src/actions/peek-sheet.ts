import type { NodeId, ObjectRef } from "../layout/types";
import type { Change, Snapshot } from "../state/commit/outcome";
import { say } from "../state/messages";

/** The peek sheet itself: open (or move) it to `ref`, or close it (`null`). Its own module: opening beside
 *  (actions/open.ts) falls back to it, and peeking (actions/peek.ts) opens beside. */
export function peekSheet({ s, env }: Snapshot, ref: ObjectRef | null, source?: NodeId): Change {
  const view = { ...s.view };
  if (ref) view.peek = ref;
  else delete view.peek;
  return {
    op: "peek",
    view,
    patch: { peekSource: ref ? (source ?? s.peekSource ?? s.view.focused) : undefined },
    msg: ref ? say(env).peek(env.kinds.title(ref)) : say(env).peekClosed,
  };
}
