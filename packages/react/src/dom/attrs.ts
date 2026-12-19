import type { Rect } from "@jali/core";

/** A data-* or ARIA flag: present (`"true"`) when on, absent (not "false") when off. */
export const flag = (on: boolean | undefined) => on || undefined;

/** Writes `r` onto `el.style` when it differs from `prev`, returning the painted rect. */
export function paintRect(el: HTMLElement, r: Rect, prev?: Rect): Rect {
  if (
    prev &&
    prev.x === r.x &&
    prev.y === r.y &&
    prev.width === r.width &&
    prev.height === r.height
  )
    return prev;
  el.style.left = `${r.x}px`;
  el.style.top = `${r.y}px`;
  el.style.width = `${r.width}px`;
  el.style.height = `${r.height}px`;
  return r;
}
