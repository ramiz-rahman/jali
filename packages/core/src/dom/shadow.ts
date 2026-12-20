/**
 * Shadow-DOM-aware DOM primitives. Every helper degrades to the plain document call in light DOM and is safe in SSR
 * (no global `document` or `ShadowRoot`) and across windows (pop-out).
 */

const docOf = (n?: Node | null) => n?.ownerDocument ?? globalThis.document;

/** The open ShadowRoot containing `n`, or null when `n` is in the light DOM or detached. */
export const shadowRootOf = (n?: Node | null): ShadowRoot | null => {
  const r = n?.getRootNode?.();
  return r?.nodeType === 11 && "host" in r ? (r as ShadowRoot) : null;
};

/** The deepest active element, piercing open Shadow DOM boundaries from `n`'s document. */
export function activeElementOf(n?: Node | null): Element | null {
  let el = docOf(n)?.activeElement ?? null;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

/** The deepest fullscreen element, checking `n`'s ShadowRoot first so a fullscreen pane in a shadow tree is found. */
export function fullscreenElementOf(n?: Node | null): Element | null {
  let el = shadowRootOf(n)?.fullscreenElement ?? docOf(n)?.fullscreenElement ?? null;
  while (el?.shadowRoot?.fullscreenElement) el = el.shadowRoot.fullscreenElement;
  return el;
}

/**
 * The originating target of a DOM event, piercing open Shadow DOM boundaries when listeners are attached on `window`
 * or `document` (where `event.target` is retargeted to the shadow host).
 */
export const eventTarget = (e: Event): EventTarget | null => e.composedPath?.()[0] ?? e.target;

/** Look up an element by `id` in `n`'s tree (ShadowRoot or Document), falling back to `document.getElementById`. */
export const elementById = (n: Node | null | undefined, id: string): HTMLElement | null =>
  shadowRootOf(n)?.getElementById?.(id) ?? docOf(n)?.getElementById(id) ?? null;

/** Hit-test `(x, y)` piercing open Shadow DOM boundaries, preferring `n`'s ShadowRoot when available. */
export function elementFromPointOf(x: number, y: number, n?: Node | null): Element | null {
  const s = shadowRootOf(n);
  let el = (s?.elementFromPoint ? s : docOf(n))?.elementFromPoint?.(x, y) ?? null;
  while (el?.shadowRoot?.elementFromPoint) {
    const inner = el.shadowRoot.elementFromPoint(x, y);
    if (!inner || inner === el) break;
    el = inner;
  }
  return el;
}

/** Find a matching ancestor even when content lives in a nested web component. */
export function closestAcrossRoots(target: EventTarget | null, selector: string): Element | null {
  let el = target as Element | null;
  while (el?.closest) {
    const match = el.closest(selector);
    if (match) return match;
    el = shadowRootOf(el)?.host ?? null;
  }
  return null;
}

/** Whether `node` is `parent` or inside it, crossing open shadow boundaries upward when needed. */
export function containsNode(
  parent: ParentNode | null | undefined,
  node: Node | null | undefined,
): boolean {
  for (let cur = node; parent && cur; cur = shadowRootOf(cur)?.host)
    if (parent.contains(cur)) return true;
  return false;
}

/** Default portal mount target for `n`: its ShadowRoot when inside one (so scoped stylesheets apply), else body. */
export const portalTargetOf = (n?: Node | null): Element | ShadowRoot =>
  shadowRootOf(n) ?? docOf(n).body;
