/**
 * The panes' element in the page: its usable size, direction and fold (measured into the core, `store.measure`), and
 * whether the person is in the instance.
 */
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { watchMeasure, type JaliStore } from "@jali/core/adapter";
import { paneHydration } from "../state/ssr";

/** The instance's usable size follows the element (minus the inset), and so does its reading direction (an
 *  ancestor's `dir`, read again when any `dir` on the page changes), unless the instance was given one.
 *  An instance that hydrates a server's HTML (`hydrating`, read on its first render) measures once its panes have
 *  hydrated (state/ssr.ts). */
export function useMeasure(store: JaliStore, hydrating: boolean) {
  const ref = useRef<HTMLElement>(null);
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
    return watchMeasure(store, el, {
      ...(hydrating ? { held: { whenReady } } : {}),
      flush: flushSync,
    });
    // Once per store: whether it was hydrating is read when the element attaches.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [store]);
  return ref;
}

/** Whether the person was last in this instance (focus or a press inside its root, its dialogs or a surface such as Pop
 *  out's window), not elsewhere on the page. Starts false: mounting an instance is not the person going there. */
export function useEngaged(store: JaliStore) {
  const engaged = useRef(false);
  useEffect(() => {
    const on = (e: Event) => {
      const t = e.target as Node | null;
      engaged.current = !!t && store.dom.contains(t);
    };
    const listen = (doc: Document) => {
      doc.addEventListener("focusin", on, true);
      doc.addEventListener("pointerdown", on, true);
      return () => {
        doc.removeEventListener("focusin", on, true);
        doc.removeEventListener("pointerdown", on, true);
      };
    };
    const offPage = listen(document);
    const offSurfaces = store.dom.eachSurface((el) =>
      el.ownerDocument !== document ? listen(el.ownerDocument) : undefined,
    );
    return () => {
      offSurfaces();
      offPage();
    };
  }, [store]);
  return engaged;
}
