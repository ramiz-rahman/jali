/**
 * The pane kinds' own rules, as the lab reads them: what a pane of a kind shows when its list selects something
 * (`follow`), what a list selects (`selects`), and a ref's title. They live in Jali's kind registry, which its public
 * read API leaves behind `jali-layout/adapter`. This file is the one place Netrunner reaches past the public API: when
 * Jali can read these publicly, only this file changes.
 */
import type { Jali, ObjectRef } from "jali-layout";
import { storeOf } from "jali-layout/adapter";

export interface KindRules {
  /** What a pane of `kind` following a list shows when the list selects `ref`: undefined when it can't show it. */
  follow(kind: string, ref: ObjectRef): ObjectRef | undefined;
  /** What a list of `kind` selects, when it is a list. */
  selects(kind: string): string | undefined;
  /** A ref's title, as its pane's header first says it. */
  title(ref: ObjectRef): string;
}

/** `jali`'s kind rules, read from its registry at each call, so a kind registered late is read too. */
export function kindRules(jali: Jali): KindRules {
  const kinds = () => storeOf(jali).env.kinds;
  return {
    follow: (kind, ref) => kinds().follow(kind, ref),
    selects: (kind) => kinds().get(kind)?.selects,
    title: (ref) => kinds().title(ref),
  };
}
