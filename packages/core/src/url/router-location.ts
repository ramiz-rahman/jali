/**
 * A location port over any client-side router (React Router, TanStack Router, Next.js App Router).
 * Jali expects `subscribe` to hear only changes it did not make (Back, Forward, a router link). Most routers report
 * every navigation, Jali's own included, so this skips only the one write Jali is waiting for; any other change of
 * the search clears that wait so a blocked or replaced write never hides a later visit.
 */
import type { LocationPort } from "../ports";

/** What a router gives `routerLocation`: read the search string, go to a new one, and hear about changes. */
export interface RouterHooks {
  /** The current search string (`"?a=1"` or `""`). */
  search(): string;
  /** Navigate to `search` on the same path (`replace: true` replaces the current history entry). */
  navigate(search: string, replace: boolean): void;
  /** Subscribe to router navigations; returns the unsubscribe function. */
  listen(onChange: () => void): () => void;
  /** Full address for "Copy link". Default: `window.location.href` in a browser, else `search()`. */
  href?: (() => string) | undefined;
}

/** Wrap a router's search, navigate and listen hooks as a `LocationPort` for `urlSync({ location })`. */
export function routerLocation(router: RouterHooks): LocationPort {
  let mine: string | null = null;
  let last = router.search();
  return {
    search: () => router.search(),
    href: () =>
      router.href?.() ?? (typeof window !== "undefined" ? window.location.href : router.search()),
    navigate(search, mode) {
      mine = search;
      router.navigate(search, mode === "replace");
    },
    subscribe(fn) {
      return router.listen(() => {
        const now = router.search();
        if (now === last) return;
        last = now;
        const own = now === mine;
        mine = null;
        if (!own) fn();
      });
    },
  };
}
