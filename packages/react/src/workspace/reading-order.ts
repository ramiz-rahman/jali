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
  const came = useRef<string[]>([]).current;
  const ids = frames.map((f) => f.node.id);
  for (const id of ids) if (!came.includes(id)) came.push(id);
  useIsomorphicLayoutEffect(() =>
    ids.forEach((id, i) => {
      const el = els.get(id)!;
      const parent = el.parentElement!;
      const move = "moveBefore" in parent ? "moveBefore" : "insertBefore";
      // The frames come first in their parent, so a pane's place in the order is its place there.
      const at = () => parent.children[i] as HTMLElement;
      // The pane that moved has focus. In the way of this one, it goes behind the rest until its own turn.
      if (at() !== el && at().dataset.focused)
        parent[move](at(), parent.children[ids.length] ?? null);
      if (at() !== el) parent[move](el, at());
    }),
  );
  return came.flatMap((id) => frames.filter((f) => f.node.id === id));
}
