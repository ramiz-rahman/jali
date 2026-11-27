/**
 * A pane that shows another object starts at its top: a day pane following the overview to another day, a place pane
 * following the map to another place. Without it the new object opens part way down, where the last one was scrolled
 * to, its title cut off. Not on the first render, and not while the object stays the same.
 */
import { useLayoutEffect, useRef, type RefObject } from "react";

export function useTopOnChange(scroller: RefObject<HTMLElement | null>, object: unknown) {
  const shown = useRef(object);
  useLayoutEffect(() => {
    if (Object.is(shown.current, object)) return;
    shown.current = object;
    scroller.current?.scrollTo({ top: 0 });
  }, [scroller, object]);
}
