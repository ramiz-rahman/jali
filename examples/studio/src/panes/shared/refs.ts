/**
 * Studio's kinds by name, and what a ref (a pane's object, a list's selection) names, read once and typed. A ref's
 * params come from links and storage as plain values, so each is checked: a session must be one the library has.
 *
 * This is the leaf the kinds share: it imports no kind. A kind's definition takes its name from here, and anything that
 * reads a ref or makes the library's reads it here, so no pane imports another kind's module to read a ref (an import
 * cycle between kinds would leave one undefined while the others are made).
 *
 * Every Studio ref but the library's and the credits' names a session; the segment detail's also names a segment.
 */
import type { ObjectRef } from "jali-layout";
import { isSession, type SessionId } from "../../sessions/ids";

export const KIND = {
  library: "library",
  transcript: "transcript",
  timeline: "timeline",
  mixer: "mixer",
  markers: "markers",
  clip: "clip",
  credits: "credits",
} as const;

/** The session `ref` names, if it names one in the library. */
export function sessionOf(ref: ObjectRef | undefined): SessionId | undefined {
  const session = ref?.params.session;
  return isSession(session) ? session : undefined;
}

/** The segment a ref names, if it is a segment detail's ref in a session the library has. */
function clipOf(ref: ObjectRef | undefined): { session: SessionId; segment: string } | undefined {
  const session = sessionOf(ref);
  const segment = ref?.params.segment;
  return ref?.kind === KIND.clip && session && typeof segment === "string"
    ? { session, segment }
    : undefined;
}

/** The segment a segment detail's ref names: in `session`, when one is given, else in any session. */
export function segmentOf(ref: ObjectRef | undefined, session?: SessionId): string | undefined {
  const c = clipOf(ref);
  return c && (session === undefined || c.session === session) ? c.segment : undefined;
}

/** The library, as a ref to open. */
export const libraryRef = (): ObjectRef => ({ kind: KIND.library, params: {} });
