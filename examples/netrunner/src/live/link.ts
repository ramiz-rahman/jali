/**
 * The person's internet link, held by one measurement at a time: two at once would share it, and each would report
 * about half. A measurement takes the link before it starts and frees it when it ends, however it ends; one that
 * can't take it doesn't start. The panes read `linkStore` to say what is waiting for what.
 */
import { createStore } from "#src/store.ts";

/** What holds the link: the connection measurement, the M-Lab comparison, or nothing. */
export type LinkHolder = "connection" | "mlab";

export const linkStore = createStore<LinkHolder | null>(null);

/** Take the link for `who`; false when something else holds it. */
export function takeLink(who: LinkHolder): boolean {
  if (linkStore.get() !== null) return false;
  linkStore.set(who);
  return true;
}

export function freeLink(who: LinkHolder) {
  if (linkStore.get() === who) linkStore.set(null);
}
