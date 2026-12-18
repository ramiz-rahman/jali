/**
 * Public core factories for Docks (`dock` and `docks`), exported from `jali-layout/docks` (wrapped by React to also
 * attach the React renderer part).
 */
import type { NodeId, ObjectRef } from "../layout/types";
import { serviceOf, type Feature } from "../features/feature";
import { docksEn } from "../state/feature-messages";
import { createDocksEngine } from "./engine";
import type { DockDefinition, DockOptions, DockPlace } from "./types";

const DEFAULT_PLACES: readonly DockPlace[] = ["left", "right", "top", "bottom", "float", "out"];

/** Declare a dock: a pane with the app's lifetime at an edge of the workspace (`docks([dock("assistant", ...)])`). */
export function dock<R extends ObjectRef = ObjectRef>(
  id: NodeId,
  ref: R,
  options: DockOptions = {},
): DockDefinition<R> {
  const given = options.places?.length ? [...new Set(options.places)] : [...DEFAULT_PLACES];
  const at = options.at ?? given.find((p): p is DockDefinition["at"] => p !== "out") ?? "right";
  const places = given.includes(at) ? given : [at, ...given];
  return Object.freeze({
    id,
    ref,
    at,
    places,
    size: options.size ?? {},
    open: options.open ?? false,
    ...(options.label ? { label: options.label } : {}),
  });
}

/** Core docks feature (framework-free; React's `docks()` wraps this to attach its UI part). */
export function coreDocks(list: readonly DockDefinition[]): Feature {
  const engine = createDocksEngine(list);
  return {
    id: "docks",
    words: docksEn,
    services: { docks: engine },
    boot: (store) => {
      const initial = engine.initialState(store.storage);
      store.set({ docks: initial });
    },
    start: (store) => {
      let last = store.settled().docks;
      return store.subscribe(() => {
        const cur = store.settled().docks;
        if (!cur || cur === last) return;
        const window = serviceOf(store.env, "popOutWindow");
        const prev = last;
        last = cur;
        if (window && prev)
          for (const { id } of list) {
            if (
              prev.byId[id]!.poppedOut &&
              !cur.byId[id]!.poppedOut &&
              window.pane(store, id) === id
            )
              window.close(store, id);
          }
        engine.persist(store.storage, cur);
      });
    },
  };
}
