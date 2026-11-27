/**
 * Whether a box that scrolls has more below what shows, kept as its `data-more` attribute: the styles fade its foot
 * while there is, so a row cut short at the edge reads as "more below", not as the end.
 */
import { useLayoutEffect, type RefObject } from "react";

export function useMoreBelow(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () =>
      el.toggleAttribute("data-more", el.scrollTop + el.clientHeight < el.scrollHeight - 1);
    update();
    el.addEventListener("scroll", update, { passive: true });
    // The box changes size with its pane, and what is in it as prices tick.
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    ro?.observe(el);
    for (const child of el.children) ro?.observe(child);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, [ref]);
}
