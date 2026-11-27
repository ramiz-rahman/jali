/**
 * How a narrow pane header gives way before its title does, or before its tabs go behind "+N": Jali's buttons move
 * into ⋯ first, then, for the title only, the app's go.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";

/** How far a narrow header has given way: 1, Jali's tuck, maximise, full screen and pop out moved into ⋯; 2, the app's controls hidden too. */
export type NarrowLevel = 0 | 1 | 2;

/** The shown title: the pane's own, or the shown tab's in a header that holds tabs. */
const TITLE = '.jali-pane-title h2, [role="tab"][aria-selected="true"] .jali-tab-title';
/** The tabs that scroll, in a header that holds tabs. */
const TABS = ".jali-tabs";
/** "A few characters": the title gives way below this many ems. */
const MIN_EMS = 3;
/** Room to spare before a narrow header takes its buttons back, so a width at the edge doesn't flicker. */
const SLACK = 8;

function fontSize(el: HTMLElement): number {
  const px = parseFloat(getComputedStyle(el).fontSize);
  return px > 0 ? px : 13;
}

/**
 * How much wider the header must be for what it shows to fit at level `at`, or 0 when it fits: the shown title cut
 * short below a few characters (`MIN_EMS`) at any level; at the first, tabs past the strip's edge too, so two short tabs
 * aren't one and "+1" for want of the maximise button's room. The app's controls (the second step) are not traded for
 * tabs: a tab behind "+N" is a click away, as the controls in ⋯ would be.
 */
function shortBy(h: HTMLElement, title: HTMLElement | null, at: NarrowLevel): number {
  if (title) {
    const tw = title.clientWidth;
    const min = MIN_EMS * fontSize(title);
    if (title.scrollWidth > tw + 1 && tw < min) return min - tw;
  }
  const tabs = at === 0 ? h.querySelector<HTMLElement>(TABS) : null;
  const over = tabs ? tabs.scrollWidth - tabs.clientWidth : 0;
  return over > 1 ? over : 0;
}

/**
 * The header gives way a step at a time while what it shows doesn't fit (`shortBy`), up to `max`. Each step remembers
 * the header width at which it would fit with the step undone, and the header takes it back past that width.
 * Measured, not a container query: what fits depends on the title, the tabs and the buttons, not on one width.
 */
export function useNarrowHeader(ref: RefObject<HTMLElement | null>, max: NarrowLevel): NarrowLevel {
  const [level, setLevel] = useState<NarrowLevel>(0);
  const now = useRef<NarrowLevel>(0);
  const back = useRef<number[]>([]);
  const cap = useRef(max);
  cap.current = max;
  const watched = useRef<{ ro: ResizeObserver | null; title: Element | null }>({
    ro: null,
    title: null,
  });

  const check = useCallback(() => {
    const h = ref.current;
    if (!h) return;
    let at = Math.min(now.current, cap.current) as NarrowLevel;
    back.current.length = at;
    const w = h.clientWidth;
    const t = h.querySelector<HTMLElement>(TITLE);
    if (watched.current.title !== t) {
      if (watched.current.title) watched.current.ro?.unobserve(watched.current.title);
      if (t) watched.current.ro?.observe(t);
      watched.current.title = t;
    }
    if (at > 0 && w >= back.current[at - 1]!) {
      at = (at - 1) as NarrowLevel;
      back.current.length = at;
    } else if (at < cap.current) {
      const need = shortBy(h, t, at);
      if (need > 0) {
        back.current[at] = w + need + SLACK;
        at = (at + 1) as NarrowLevel;
      }
    }
    if (at !== now.current) {
      now.current = at;
      setLevel(at);
    }
  }, [ref]);

  // After a render that changed the shown title (a new title or tab: its element or its text) or the step, and whenever
  // the header or the title changes size (the observer below: a button that comes or goes resizes the title). A render
  // that changed none of them (the focus moved, the pane was resized) reads no widths. Without an observer, every
  // render checks.
  const seen = useRef<{
    title: Element | null;
    text: string | null;
    at: NarrowLevel;
    max: number;
  } | null>(null);
  useIsomorphicLayoutEffect(() => {
    const title = ref.current?.querySelector(TITLE) ?? null;
    const now = { title, text: title?.textContent ?? null, at: level, max };
    const was = seen.current;
    seen.current = now;
    if (
      was &&
      watched.current.ro &&
      was.title === now.title &&
      was.text === now.text &&
      was.at === now.at &&
      was.max === now.max
    )
      return;
    check();
  });
  useEffect(() => {
    const h = ref.current;
    if (!h || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => check());
    watched.current = { ro, title: null };
    ro.observe(h);
    check();
    return () => {
      ro.disconnect();
      watched.current = { ro: null, title: null };
    };
  }, [ref, check]);

  return Math.min(level, max) as NarrowLevel;
}
