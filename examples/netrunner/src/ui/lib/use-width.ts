/**
 * A box's width, for the visuals that draw in real pixels (the speed dial, the channel tuner, the subnet map, the
 * packet timeline, the bytes), so their 11px labels stay 11px at any pane size.
 */
import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * The width of the element in `ref`, measured before paint and again whenever it resizes; 0 until it is there.
 * `content`: inside its padding, the width its content is laid out in.
 */
export function useWidth(
  ref: RefObject<HTMLElement | null> | null,
  { content = false }: { content?: boolean } = {},
): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref?.current;
    if (!el) return;
    const measure = () => {
      if (!content) return setWidth(el.clientWidth);
      const css = getComputedStyle(el);
      setWidth(el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, content]);
  return width;
}
