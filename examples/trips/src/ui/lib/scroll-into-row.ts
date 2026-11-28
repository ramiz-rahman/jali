/**
 * Bring a pane into view where it sits in a row that scrolls (the week, in Days), without moving focus: choosing a
 * day in the overview, by a click or J and K, shows it, and the keys stay in the list. The row is the nearest
 * ancestor that scrolls sideways; the browser scrolls it and Jali records where it rests. Jali's `focus` scrolls a
 * pane into view too, but takes the focus with it (FINDINGS.md).
 */
import type { NodeId } from "jali-layout";

export function scrollIntoRow(pane: NodeId) {
  const el = document.querySelector<HTMLElement>(`[data-pane="${CSS.escape(pane)}"]`);
  let row = el?.parentElement;
  while (row && !/(auto|scroll)/.test(getComputedStyle(row).overflowX)) row = row.parentElement;
  if (!el || !row) return;
  const box = row.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const by = r.left < box.left ? r.left - box.left : r.right > box.right ? r.right - box.right : 0;
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (by) row.scrollBy({ left: by, behavior: smooth ? "smooth" : "auto" });
}
