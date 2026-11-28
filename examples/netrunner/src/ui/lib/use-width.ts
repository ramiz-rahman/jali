/**
 * A box's width, for the visuals that draw in real pixels (the speed dial, the channel tuner, the subnet map, the
 * packet timeline), so their 11px labels stay 11px at any pane size.
 */
import { useLayoutEffect, useState, type RefObject } from "react";

/** The width of the element in `ref`, measured before paint and again whenever it resizes; 0 until it is there. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
