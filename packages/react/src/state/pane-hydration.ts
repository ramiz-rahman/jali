/**
 * The pane boundaries of an instance that hydrates a server's HTML, as they hydrate (state/ssr.ts says why the
 * instance waits for them): measuring, and bringing back what the device kept, wait until none is left.
 */
import type { JaliStore } from "@jali/core/adapter";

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
