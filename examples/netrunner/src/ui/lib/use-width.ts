/**
 * A box's width, for the visuals that draw in real pixels (the speed dial, the channel tuner, the subnet map, the
 * packet timeline, the bytes), so their 11px labels stay 11px at any pane size.
 */
import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/**
 * The width of the element in `ref`, measured before paint and again whenever it resizes; 0 until it is there.
 * `content`: inside its padding, the width its content is laid out in.
 */
export function useWidth(
  ref: RefObject<HTMLElement | null> | null,
  { content = false }: { content?: boolean } = {},
): number {
  const [width, setWidth] = useState(0);
  const [el, setEl] = useState<HTMLElement | null>(null);
  // The element as the ref has it now. Looked for before paint, and again after it: an ancestor's ref (the pane
  // body's) is attached after this component's layout effects on the commit that mounts both.
  useLayoutEffect(() => setEl(ref?.current ?? null), [ref]);
  useEffect(() => setEl(ref?.current ?? null), [ref]);
  useLayoutEffect(() => {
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
  }, [el, content]);
  return width;
}
