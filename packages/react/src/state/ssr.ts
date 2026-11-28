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
import { SERVER_PLATFORM, type JaliStore, type KeySequence, type Keymap } from "@jali/core/adapter";
import { useStore } from "./context";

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

const noHover = (on: () => void) => {
  const q = typeof matchMedia === "function" ? matchMedia("(hover: none)") : undefined;
  q?.addEventListener?.("change", on);
  return () => q?.removeEventListener?.("change", on);
};

/** A screen without hover (touch): false on a server and while hydrating, as the server can't know. */
export const useNoHover = (): boolean =>
  useSyncExternalStore(
    noHover,
    () => typeof matchMedia === "function" && matchMedia("(hover: none)").matches,
    () => false,
  );

/** The instance's keymap for printing labels: the server's platform until the page has hydrated. */
export function useKeymap(): Keymap {
  const keymap = useStore().keymap;
  return useHydrated() ? keymap : keymap.forPlatform(SERVER_PLATFORM);
}

/** The pane boundaries of one instance that mounted before their content did. */
export interface PaneHydration {
  /** A boundary mounted, and its content hasn't yet: it is still hydrating, or waiting for its data. */
  wait(boundary: object): void;
  /** That boundary's content mounted (or the boundary went away): it no longer holds anything back. */
  arrive(boundary: object): void;
  /** Runs `then` once no boundary waits: now, or when the last one arrives. Returns a cancel. */
  whenSettled(then: () => void): () => void;
}

const workspaces = new WeakMap<JaliStore, PaneHydration>();

function createPaneHydration(): PaneHydration {
  const waiting = new Set<object>();
  const queued = new Set<() => void>();
  return {
    wait: (boundary) => void waiting.add(boundary),
    arrive(boundary) {
      if (!waiting.delete(boundary) || waiting.size) return;
      const run = [...queued];
      queued.clear();
      for (const then of run) then();
    },
    whenSettled(then) {
      if (!waiting.size) {
        then();
        return () => {};
      }
      queued.add(then);
      return () => void queued.delete(then);
    },
  };
}

/** The instance's pane boundaries, as they hydrate. One per instance, the same object every time. */
export function paneHydration(store: JaliStore): PaneHydration {
  let gate = workspaces.get(store);
  if (!gate) workspaces.set(store, (gate = createPaneHydration()));
  return gate;
}
