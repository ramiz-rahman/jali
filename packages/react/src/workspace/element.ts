/**
 * The panes' element in the page: its usable size, direction and fold (measured into the core, `store.measure`), and
 * whether the person is in the instance.
 */
import { useEffect, useRef } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { eventTarget, holdHeavyPanes, watchMeasure, type JaliStore } from "@jali/core/adapter";
import { listen } from "../dom/attrs";
import { paneHydration } from "../state/ssr";

const HOLD_SETTLE_MS = 120;

/** Holds visible `holdWhileResizing` panes across burst container/window resizes until resizing settles. */
function resizeHold(store: JaliStore) {
  let held: (() => void)[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    clearTimeout(timer);
    for (const stop of held.splice(0)) stop();
  };
  const onResize = () => {
    if (store.dom.dragging()) return;
    if (!held.length) held = holdHeavyPanes(store, store.model().visible);
    if (!held.length) return;
    clearTimeout(timer);
    timer = setTimeout(release, HOLD_SETTLE_MS);
  };
  return { onResize, release };
}

/** The instance's usable size follows the element (minus the inset), and so does its reading direction (an
 *  ancestor's `dir`, read again when any `dir` on the page changes), unless the instance was given one.
 *  An instance that hydrates a server's HTML (`hydrating`, read on its first render) measures once its panes have
 *  hydrated (state/ssr.ts). */
export function useMeasure(store: JaliStore, hydrating: boolean) {
  const ref = useRef<HTMLElement>(null);
  const held = useRef(hydrating);
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A paneHydration's `whenSettled` is the hold's `whenReady`. What this device kept comes back first, before the
    // first measure fits the layout to the window (state/hydration.ts).
    const whenReady = (then: () => void) =>
      paneHydration(store).whenSettled(() => {
        store.endHydration();
        then();
      });
    const heavy = resizeHold(store);
    const stop = watchMeasure(store, el, {
      ...(held.current ? { held: { whenReady } } : {}),
      onResize: heavy.onResize,
    });
    return () => {
      heavy.release();
      stop();
    };
  }, [store]);
  return ref;
}

/** Whether the person was last in this instance (focus or a press inside its root, its dialogs or a surface such as Pop
 *  out's window), not elsewhere on the page. Starts false: mounting an instance is not the person going there. */
export function useEngaged(store: JaliStore) {
  const engaged = useRef(false);
  useEffect(() => {
    const on = (e: Event) => {
      const t = eventTarget(e) as Node | null;
      engaged.current = !!t && store.dom.contains(t);
    };
    const watch = (doc: Document) => {
      const offFocus = listen(doc, "focusin", on, true);
      const offDown = listen(doc, "pointerdown", on, true);
      return () => {
        offFocus();
        offDown();
      };
    };
    const offPage = watch(document);
    const offSurfaces = store.dom.eachSurface((el) =>
      el.ownerDocument !== document ? watch(el.ownerDocument) : undefined,
    );
    return () => {
      offSurfaces();
      offPage();
    };
  }, [store]);
  return engaged;
}
