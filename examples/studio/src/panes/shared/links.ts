/**
 * How Studio's panes reach each other, shared by the panes, the chrome and ⌘K: which pane shows what. (Opening what
 * follows a list, and showing any object in view, are the examples' kit's: `openFollowing` and `show`.)
 *
 * Studio's links between panes: the library selects a session's transcript (`transcript({ session })`) and its
 * followers (transcript, timeline, mixer, markers) show that session; the transcript selects a segment
 * (`clip({ session, segment })`) and the segment detail that follows it shows that segment.
 *
 * The verbs that move the work are here too, for every caller (the panes, ⌘K, the boot, a layout opening): `workOn`
 * and `selectSegment`.
 */
import type { Jali, NodeId, ObjectRef } from "jali-layout";
import { followerOf } from "@jali-examples/shared/kit/workspace";
import type { Engine } from "../../audio/engine";
import type { SessionId } from "../../sessions/ids";
import { KIND, sessionOf } from "./refs";

const panes = (jali: Jali) => jali.model().panes;

// The two refs the verbs select, made from the kinds' names: the kinds use these links, so this module can't import
// their definitions (`transcript({ session })`, `clip({ session, segment })`) without an import cycle. Same refs.
const transcriptRef = (session: SessionId): ObjectRef => ({
  kind: KIND.transcript,
  params: { session },
});
const clipRef = (session: SessionId, segment: string): ObjectRef => ({
  kind: KIND.clip,
  params: { session, segment },
});

/**
 * Work on `session`: the library selects it, so the panes that follow it show it, and the transport loads it. The one
 * way the session being worked on changes: from the library's keys, ⌘K "Open session…", the boot and a layout
 * opening.
 */
export function workOn(
  jali: Jali,
  engine: Engine,
  session: SessionId,
  list: NodeId | undefined = libraryOf(jali)?.id,
) {
  if (list) jali.actions.select(list, transcriptRef(session));
  engine.load(session);
}

/** Select `segment` in the transcript that shows its session, if one is open: its detail follows. */
export function selectSegment(jali: Jali, session: SessionId, segment: string) {
  const pane = panes(jali).find(
    (p) => p.ref.kind === KIND.transcript && sessionOf(p.ref) === session,
  );
  if (pane) jali.actions.select(pane.id, clipRef(session, segment));
}

/** The library: one in every layout (presets.ts), though the person may close it or open another. */
const libraryOf = (jali: Jali) => panes(jali).find((p) => p.ref.kind === KIND.library);

/** The session the person is working on: what the library's followers show, else what any pane shows. */
export function sessionInLayout(jali: Jali): SessionId | undefined {
  const list = libraryOf(jali);
  const follower = list && followerOf(jali, list.id);
  return (
    sessionOf(follower?.ref) ??
    panes(jali)
      .map((p) => sessionOf(p.ref))
      .find(Boolean)
  );
}
