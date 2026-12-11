import { useCallback } from "react";

/**
 * A ref that makes its element inert while `on`: out of the tab order, the accessibility tree and the pointer. Set as
 * the DOM property rather than the `inert` prop, because React 18 drops an `inert` it doesn't know, and React 19
 * reads `inert=""` as false. The same in both. `keep`, when given, holds the element too (a plain `{ current }`, as
 * React 18 types a ref it made from `null` read-only).
 */
export function useInert(on: boolean, keep?: { current: HTMLElement | null }) {
  return useCallback(
    (el: HTMLElement | null) => {
      if (keep) keep.current = el;
      if (el) el.inert = on;
    },
    [on, keep],
  );
}
