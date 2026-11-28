import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * An element's content width in whole pixels, kept up to date; 0 until it is measured. The chart and the diagram draw
 * at it, so their text keeps its size however wide the pane is.
 */
export function useWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.floor(el.clientWidth));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}
