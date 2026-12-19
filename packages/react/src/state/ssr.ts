/**
 * Server rendering and hydration: what the first render must agree on with a server's, and how an instance that
 * hydrates a server's HTML keeps its panes' markup on React 18.
 *
 * **The first render.** A server can't know the reader's platform or browser, so
 * prerendered HTML prints keys for "other" and has no Pop out; hydration renders the same, then React renders again
 * with the browser's own values. A page rendered only in the browser (createRoot) gets them on its first render.
 *
 * **The panes' boundaries.** Each pane's content sits in its own Suspense boundary (PaneBoundary.tsx). React hydrates those boundaries after the
 * rest of the page, at the lowest priority. React 18 can't take an update that reaches a boundary before then: it
 * throws the server's markup away and renders the boundary again in the browser ("This Suspense boundary received an
 * update before it finished hydrating"). React 19 hydrates the boundary first instead. An update from the store always
 * arrives synchronously (useSyncExternalStore), so `startTransition` can't help; it has to wait.
 *
 * The update that reaches a pane is the instance measuring itself as it mounts: a size other than the server's can
 * pause or fold a pane, which its content hears. So an instance that hydrates holds its measuring (Panes.tsx)
 * until each pane boundary that mounted with it has hydrated, and then measures at once. The rest of the page is
 * interactive meanwhile. Nothing waits in an instance rendered in the browser.
 */
import { useSyncExternalStore } from "react";
import { SERVER_PLATFORM, type KeySequence, type Keymap } from "@jali/core/adapter";
import { useStore } from "./context";
export { paneHydration, type PaneHydration } from "./pane-hydration";

const noSubscribe = () => () => {};

/** False on a server and while hydrating; true after, and on every render of a page rendered in the browser. Public:
 *  a part of the app that must not render on a server (or must render the same there) asks it. */
export const useHydrated = (): boolean =>
  useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );

/** The Escape key, as a tooltip names it (`keymap.format(ESCAPE)`): what closes a dialog, the peek, or a maximised
 *  or full-screen pane. */
export const ESCAPE: KeySequence = [{ key: "Escape" }];

type HoverQuery = {
  mm: typeof matchMedia;
  mql: MediaQueryList;
  matches: boolean;
  subs: Set<() => void>;
  onChange: () => void;
};
let hoverCache: HoverQuery | null = null;

function hoverQuery(): HoverQuery | null {
  if (typeof matchMedia !== "function") return null;
  if (hoverCache && hoverCache.mm === matchMedia) return hoverCache;
  if (hoverCache) hoverCache.mql.removeEventListener?.("change", hoverCache.onChange);
  const mql = matchMedia("(hover: none)");
  const subs = new Set<() => void>();
  const entry: HoverQuery = {
    mm: matchMedia,
    mql,
    matches: !!mql.matches,
    subs,
    onChange: () => {
      entry.matches = !!entry.mql.matches;
      for (const fn of entry.subs) fn();
    },
  };
  mql.addEventListener?.("change", entry.onChange);
  hoverCache = entry;
  return entry;
}

const noHover = (on: () => void) => {
  const q = hoverQuery();
  if (!q) return () => {};
  q.subs.add(on);
  return () => void q.subs.delete(on);
};

const getNoHover = () => hoverQuery()?.matches ?? false;
const serverNoHover = () => false;

/** A screen without hover (touch): false on a server and while hydrating, as the server can't know. */
export const useNoHover = (): boolean => useSyncExternalStore(noHover, getNoHover, serverNoHover);

/** The instance's keymap for printing labels: the server's platform until the page has hydrated. */
export function useKeymap(): Keymap {
  const keymap = useStore().keymap;
  return useHydrated() ? keymap : keymap.forPlatform(SERVER_PLATFORM);
}
