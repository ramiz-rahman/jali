export { paintRect } from "@jali/core/adapter";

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
