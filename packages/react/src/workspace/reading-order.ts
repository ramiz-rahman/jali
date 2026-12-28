import { useContext, useRef } from "react";
import type { Frame } from "@jali/core/adapter";
import { LiveRectsContext } from "../pane/frame-context";
import { useIsomorphicLayoutEffect } from "../layout-effect";

/**
 * The frames in the order they first came, so React never moves one: it would take the element out of the page and put
 * it back, which resets its scroll, reloads its iframes and plays the entrance of a new pane (`@starting-style`). The
 * elements are put in reading order here instead, for Tab and screen readers. `moveBefore` moves one without taking it
 * out. A browser without it takes out the pane that moved, and leaves the panes it passed alone.
 */
export function useReadingOrder(frames: Frame[]): Frame[] {
  const { els } = useContext(LiveRectsContext)!;
  const came = useRef(new Set<string>()).current;
  const ids = frames.map((f) => f.node.id);
  // Only the panes here now, so a long session's closed ones don't pile up. A Set keeps the order they came in.
  for (const id of came) if (!ids.includes(id)) came.delete(id);
  for (const id of ids) came.add(id);
  useIsomorphicLayoutEffect(() =>
    ids.forEach((id, i) => {
      const el = els.get(id)!;
      const parent = el.parentElement!;
      const move = "moveBefore" in parent ? "moveBefore" : "insertBefore";
      // The frames come first in their parent, so a pane's place in the order is its place there. At the end of the
      // parent there is none, which the DOM takes as null.
      const at = (n: number) => parent.children[n] as HTMLElement;
      // The pane that moved has focus. In the way of this one, it goes behind the rest until its own turn.
      if (at(i) !== el && at(i).dataset.focused) parent[move](at(i), at(ids.length));
      if (at(i) !== el) parent[move](el, at(i));
    }),
  );
  return [...came].map((id) => frames[ids.indexOf(id)]!);
}
