/** The reading direction an element is laid out in: its computed `direction` (an ancestor's `dir="rtl"`). */
import type { Direction } from "../layout/types";
import { shadowRootOf } from "./shadow";

const readDirection = (el: Element | null | undefined): Direction =>
  el && globalThis.window?.getComputedStyle?.(el).direction === "rtl" ? "rtl" : "ltr";

/** First guess before the instance is on screen: the page's direction. */
export const pageDirection = (): Direction => readDirection(globalThis.document?.documentElement);

/** Calls `fn` when any element's `dir` changes on the page (or in `el`'s ShadowRoot). Returns the stop. */
export function watchDirection(fn: () => void, el?: Element | null): () => void {
  const doc = globalThis.document;
  if (typeof MutationObserver === "undefined" || !doc) return () => {};
  const mo = new MutationObserver(fn);
  const opts = { attributes: true, attributeFilter: ["dir"], subtree: true };
  for (const r of [doc.documentElement, shadowRootOf(el)]) if (r) mo.observe(r, opts);
  return () => mo.disconnect();
}

/** The instance's direction: fixed by `createJali({ dir })`, else the element's. */
export const directionOf = (fixed: Direction | undefined, el: Element | null | undefined) =>
  fixed ?? readDirection(el);

/** The arrow that moves forward in reading order along a row: → left to right, ← right to left. */
const forwardArrow = (dir: Direction) => (dir === "rtl" ? "ArrowLeft" : "ArrowRight");
/** +1 for the arrow that moves forward along a row in `dir`, -1 for the one back, 0 for any other key. */
export const inlineStep = (key: string, dir: Direction) =>
  key === forwardArrow(dir) ? 1 : key === "ArrowLeft" || key === "ArrowRight" ? -1 : 0;

/** How far a row that scrolls has scrolled from its start, and how far it can (right to left, `scrollLeft` counts
 *  down from 0). */
export function scrolledFromStart(el: Element): { pos: number; max: number; rtl: boolean } {
  const rtl = readDirection(el) === "rtl";
  return {
    pos: rtl ? -el.scrollLeft : el.scrollLeft,
    max: el.scrollWidth - el.clientWidth,
    rtl,
  };
}
