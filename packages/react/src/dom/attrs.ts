import type { Rect } from "@jali/core";

/** A data-* or ARIA flag: present (`"true"`) when on, absent (not "false") when off. */
export const flag = (on: boolean | undefined) => on || undefined;

/** Joins truthy class names. */
export const cx = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

/** Subscribes to a DOM event and returns its cleanup function. */
export function listen<K extends keyof DocumentEventMap>(
  target: EventTarget,
  type: K,
  fn: (e: DocumentEventMap[K]) => void,
  opts?: boolean | AddEventListenerOptions,
): () => void;
export function listen(
  target: EventTarget,
  type: string,
  fn: EventListener,
  opts?: boolean | AddEventListenerOptions,
): () => void;
export function listen(
  target: EventTarget,
  type: string,
  fn: EventListener,
  opts?: boolean | AddEventListenerOptions,
) {
  target.addEventListener(type, fn, opts);
  return () => target.removeEventListener(type, fn, opts);
}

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
  const s = el.style;
  if (!prev || prev.x !== r.x) s.left = `${r.x}px`;
  if (!prev || prev.y !== r.y) s.top = `${r.y}px`;
  if (!prev || prev.width !== r.width) s.width = `${r.width}px`;
  if (!prev || prev.height !== r.height) s.height = `${r.height}px`;
  return r;
}
