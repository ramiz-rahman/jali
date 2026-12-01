/**
 * The pane kinds' own rules, as the lab reads them: what a pane of a kind shows when its list selects something
 * (`follow`), what a list selects (`selects`), and a ref's title, from the instance's kinds (`jali.kinds`).
 */
import type { Jali, ObjectRef } from "jali-layout";

export interface KindRules {
  /** What a pane of `kind` following a list shows when the list selects `ref`: undefined when it can't show it. */
  follow(kind: string, ref: ObjectRef): ObjectRef | undefined;
  /** What a list of `kind` selects, when it is a list. */
  selects(kind: string): string | undefined;
  /** A ref's title, as its pane's header first says it. */
  title(ref: ObjectRef): string;
}

/** `jali`'s kind rules, read at each call, so a kind registered late is read too. */
export function kindRules(jali: Jali): KindRules {
  return {
    follow: (kind, ref) => jali.kinds.follow(kind, ref),
    selects: (kind) => jali.kinds.get(kind)?.selects,
    title: (ref) => jali.kinds.title(ref),
  };
}
