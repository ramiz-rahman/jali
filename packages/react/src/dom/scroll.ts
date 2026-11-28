/**
 * What Jali's sideways lists share (a tab strip, the shelf, the pane switcher, a page's tabs): the edges with more
 * past them, the items scrolled out of view, and scrolling the list, never the page, to show an item.
 */
import { scrolledFromStart } from "@jali/core/adapter";

/** The edge fade's width (styles/tabs.css): a revealed tab clears it, unless it is at the strip's end. */
const FADE = 24;

/**
 * Fade an edge of `on` (`data-fade-l`, `data-fade-r`) that has items of `list` past it, so a cut-off item reads as
 * "more this way". `off` fades neither.
 */
export function fadeEdges(list: HTMLElement, on: HTMLElement = list, off = false) {
  const { pos, max, rtl } = scrolledFromStart(list);
  on.toggleAttribute(rtl ? "data-fade-r" : "data-fade-l", !off && pos > 1);
  on.toggleAttribute(rtl ? "data-fade-l" : "data-fade-r", !off && pos < max - 1);
}

/** The items of `list` (matching `items`) that are past either of its edges, even in part. */
export function scrolledOut(list: HTMLElement, items: string): HTMLElement[] {
  const box = list.getBoundingClientRect();
  return [...list.querySelectorAll<HTMLElement>(items)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.left < box.left - 1 || r.right > box.right + 1;
  });
}

/**
 * Scrolls `el`'s list (its parent) so `el` is in it, and nothing else: `scrollIntoView` would also scroll the page to
 * this instance, pulling the reader away from wherever they are (a docs page with several instances).
 */
export function revealInList(el: HTMLElement | null) {
  const list = el?.parentElement;
  if (!el || !list) return;
  // By the boxes on screen, so it reads the same right to left, where scrollLeft counts down from 0.
  const r = el.getBoundingClientRect();
  const l = list.getBoundingClientRect();
  if (r.left < l.left) list.scrollLeft -= l.left - r.left;
  else if (r.right > l.right) list.scrollLeft += r.right - l.right;
}

/**
 * Keep a tab visible by scrolling only its strip (`.jali-tabs`), clear of the strip's fade. Measured against the strip
 * itself (a tab's offsetLeft is from the header). A tab wider than the strip shows its start.
 */
export function revealTab(el: HTMLElement | null) {
  const strip = el?.closest<HTMLElement>(".jali-tabs");
  if (!el || !strip) return;
  // Measured from the strip's start: its left, or its right when the strip reads right to left.
  const { pos, rtl } = scrolledFromStart(strip);
  const r = el.getBoundingClientRect(),
    box = strip.getBoundingClientRect();
  const start = (rtl ? box.right - r.right : r.left - box.left) + pos;
  const end = start + el.offsetWidth;
  const view = strip.clientWidth;
  const scrollTo = (p: number) => (strip.scrollLeft = rtl ? -p : p);
  // A tab that fills the strip (shortened to fit, styles/tabs.css) shows from its start, with no fade before it.
  if (end - start >= view - 1) scrollTo(start);
  else if (start < pos + (pos > 0 ? FADE : 0)) scrollTo(Math.max(0, start - FADE));
  else if (end > pos + view) scrollTo(end - view + FADE);
}
