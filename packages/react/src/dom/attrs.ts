export { paintRect } from "@jali/core/adapter";

/** A data-* or ARIA flag: present (`"true"`) when on, absent (not "false") when off. */
export const flag = (on: boolean | undefined) => on || undefined;

/** Joins truthy class names. */
export const cx = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

/**
 * Gives one of Jali's own elements the inline style its server HTML named, as its ref. A strict `style-src` drops style
 * attributes, and React, hydrating, takes the server's to be there and writes none: without `position` a divider covers
 * the panes. The policy allows a script to set a style, and this does. An element the browser rendered already has its
 * style. Never for an element of the app's, which the policy may be there to stop.
 */
export function ownStyle(el: ParentNode | null) {
  const { style } = (el ?? {}) as Partial<HTMLElement>;
  const css = style && !style.length && (el as HTMLElement).getAttribute("style");
  if (css) style.cssText = css;
}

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
