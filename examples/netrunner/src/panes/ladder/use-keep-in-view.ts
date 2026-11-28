/**
 * Keep the ladder's packet in view in view when a list, a lesson or the replay moves it: below the bar that stays over
 * the log, where it sits once stuck (the pane body's top edge). Only the pane's own body scrolls, never the page. Not
 * on opening: the ends and figures above the log are the first thing to read.
 */
import { useEffect, useRef, type RefObject } from "react";
import { usePaneBody } from "#src/ui/molecules/pane-body.tsx";

export function useKeepInView({
  at,
  start,
  rows,
  bar,
}: {
  /** The row in view, by index in the window: -1 for none. */
  at: number;
  /** The window's first packet: a new window is a move too. */
  start: number;
  rows: RefObject<(HTMLElement | null)[]>;
  /** The bar that stays over the log. */
  bar: RefObject<HTMLElement | null>;
}) {
  const body = usePaneBody();
  const opened = useRef(false);
  useEffect(() => {
    const row = at >= 0 ? rows.current[at] : null;
    const scroller = body?.current;
    const sticky = bar.current;
    if (!opened.current) {
      opened.current = true;
      return;
    }
    if (!row || !scroller || !sticky) return;
    const r = row.getBoundingClientRect();
    const edge = scroller.getBoundingClientRect();
    const top = edge.top + sticky.offsetHeight + 8;
    const bottom = edge.bottom - 8;
    if (r.top < top) scroller.scrollTop -= top - r.top;
    else if (r.bottom > bottom) scroller.scrollTop += Math.min(r.bottom - bottom, r.top - top);
    // A ref's object never changes; the effect follows the arrow and the start.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [at, start]);
}
