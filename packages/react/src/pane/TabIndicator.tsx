import type { NodeId } from "@jali/core";
import { useRef, useState, type CSSProperties } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { observeResize } from "@jali/core/adapter";
import { useStore } from "../state/context";

/**
 * The strip's one underline, under the shown tab: a single element, so it runs unbroken under the tab and its close
 * button. Measured in its part of the strip (the pinned tabs, or the scrolling ones), so it scrolls with the tab, and
 * measured again whenever the part or any tab in it changes size (a rename or a mark moves the shown tab), or its tabs
 * change. The observers are set up once per shown tab, not on every render.
 */
export function TabIndicator({ active, hidden }: { active: NodeId; hidden: boolean }) {
  const { port } = useStore().dom;
  const [box, setBox] = useState<CSSProperties | null>(null);
  const line = useRef<HTMLSpanElement>(null);
  useIsomorphicLayoutEffect(() => {
    // Its own parent is the part it measures in: a ref of the parent is not attached yet when this first runs.
    const el = line.current?.parentElement;
    if (!el || hidden) return setBox(null);
    const measure = () => {
      const tab = port.tab(el, active);
      if (!tab) return setBox(null);
      const rects = [tab.getBoundingClientRect()];
      const close = tab.parentElement?.querySelector<HTMLElement>(".jali-tab-close");
      if (close && close.offsetParent !== null) rects.push(close.getBoundingClientRect());
      const c = el.getBoundingClientRect();
      const left = Math.min(...rects.map((r) => r.left)),
        right = Math.max(...rects.map((r) => r.right)),
        bottom = Math.max(...rects.map((r) => r.bottom));
      const height = line.current?.offsetHeight || 2;
      const next = {
        left: left - c.left + el.scrollLeft,
        width: right - left,
        top: bottom - c.top + el.scrollTop - height,
      };
      setBox((p) =>
        p && p.left === next.left && p.width === next.width && p.top === next.top ? p : next,
      );
    };
    measure();
    // The part and every tab in it, each watched once by one observer, and the tabs again as they come and go. Where
    // there is no ResizeObserver, the window's resize stands in for all of them (observeResize's fallback).
    const sizes = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    const offWindow = sizes ? undefined : observeResize(el, measure);
    const observed = new Set<Element>();
    const watch = () => {
      const now = new Set([el, ...el.querySelectorAll(".jali-tab-item > *")]);
      for (const t of observed)
        if (!now.has(t)) {
          sizes?.unobserve(t);
          observed.delete(t);
        }
      for (const t of now)
        if (!observed.has(t)) {
          sizes?.observe(t);
          observed.add(t);
        }
    };
    watch();
    // A tab added, closed or moved shifts the shown one without resizing anything: a change in the part's list of tabs,
    // or in a tab's own pieces. A change further inside a tab (an activity mark, a title) resizes the piece it is in,
    // which the observer above sees.
    const tabsChanged =
      typeof MutationObserver === "undefined"
        ? undefined
        : new MutationObserver((records) => {
            if (!records.some((r) => r.target === el || r.target.parentElement === el)) return;
            watch();
            measure();
          });
    tabsChanged?.observe(el, { childList: true, subtree: true });
    return () => {
      tabsChanged?.disconnect();
      sizes?.disconnect();
      offWindow?.();
    };
  }, [port, active, hidden]);
  return (
    <span
      ref={line}
      className="jali-tab-indicator"
      aria-hidden
      style={box ?? { display: "none" }}
    />
  );
}
