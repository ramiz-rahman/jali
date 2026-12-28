/** Every DOM focus move the instance makes, in one place. The store asks for them; it never touches the DOM. */
import type { NodeId } from "../layout/types";
import type { JaliDom } from "./scope";
import { activeElementOf, closestAcrossRoots, containsNode } from "./shadow";

/**
 * Focus here is in the instance's own overlays (its layer: its dialogs and menus) or any dialog: the instance never
 * pulls it into a pane.
 */
const DIALOG = "[role=dialog],[role=alertdialog],dialog";
const inProtected = (dom: JaliDom, el: Element, extra: string) =>
  containsNode(dom.layer(), el) ||
  dom.port.inDivider(el) ||
  !!closestAcrossRoots(el, `${DIALOG},${extra}`);

/** The element a pane's focus lands on: its autofocus target, else its grid (so J/K and Space keep working), else itself. */
function paneTarget(el: HTMLElement) {
  return (
    el.querySelector<HTMLElement>("[data-autofocus]") ??
    el.querySelector<HTMLElement>("[role=grid]") ??
    el
  );
}

const focusTarget = (el: HTMLElement) => paneTarget(el).focus({ preventScroll: true });

/** Focus a pane after the next paint, unless focus is on a divider or in a dialog, or the instance ended meanwhile
 *  (`life`: a replacement with the same id draws its panes under the same element ids). */
export function focusPane(dom: JaliDom, id: NodeId, life?: AbortSignal) {
  if (!globalThis.document || !globalThis.requestAnimationFrame) return;
  requestAnimationFrame(() => {
    const active = activeElementOf(dom.root());
    if (life?.aborted || (active?.closest && inProtected(dom, active, "[role=separator]"))) return;
    const el = dom.pane(id);
    if (el) focusTarget(el);
  });
}

/**
 * Keep DOM focus on the focused pane after structural changes (focus is never lost): move it there when it is on the
 * body or in another pane, but never out of a dialog, a divider, the host's own chrome (anything marked
 * `data-jali-chrome`, such as an app's top bar) or anything outside the instance's root (a toast, say).
 * `fromBody: false` leaves focus on the body too: the person has not been in this instance (it just mounted, or they
 * are elsewhere on the page), so the change is not theirs to follow.
 */
export function keepPaneFocus(
  dom: JaliDom,
  id: NodeId | undefined,
  { fromBody = true }: { fromBody?: boolean } = {},
) {
  const el = id ? dom.pane(id) : null;
  if (!el) return;
  const root = dom.root();
  const active = activeElementOf(root);
  if (containsNode(el, active)) return;
  if (!active || active === document.body) {
    if (fromBody) focusTarget(el);
    return;
  }
  if (
    (root === document || containsNode(root, active)) &&
    dom.port.inPane(active) &&
    !inProtected(dom, active, "[data-jali-chrome]")
  )
    focusTarget(el);
}

/** The tab (pane id) that holds DOM focus, if any. */
export function activeTabId(dom: JaliDom): NodeId | undefined {
  const active = globalThis.document && activeElementOf(dom.root());
  return active ? dom.port.tabOf(active) : undefined;
}

const shelfOf = (dom: JaliDom) => (globalThis.document ? dom.port.shelf(dom.root()) : null);

/** The shelf, when it is on screen (on a phone it folds into the pane switcher). */
export function shownShelf(dom: JaliDom): HTMLElement | null {
  const shelf = shelfOf(dom);
  return shelf && shelf.getClientRects().length > 0 ? shelf : null;
}

/** F6 into the shelf: its roving chip, else the region. */
export function focusShelf(dom: JaliDom, shelf: HTMLElement) {
  (dom.port.shelfChip(shelf) ?? shelf).focus();
}

/** ⌘K "Show a pane from the shelf" with several panes: focus the first chip (the shelf need not be on screen). */
export function focusShelfChip(dom: JaliDom): boolean {
  const shelf = shelfOf(dom);
  const chip = shelf && dom.port.shelfChip(shelf);
  chip?.focus();
  return !!chip;
}

const flashLater = (dom: JaliDom, find: () => HTMLElement | null) => {
  if (globalThis.window?.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  requestAnimationFrame(() => {
    const el = find();
    if (el) dom.port.flash(el);
  });
};

/**
 * A highlight on a pane, so a link that finds its object already open visibly lands somewhere instead of seeming to
 * do nothing. Skipped under reduced motion; the announcement ("Already open: …") is there either way.
 */
export const flashPane = (dom: JaliDom, paneId: NodeId) => flashLater(dom, () => dom.pane(paneId));

/** A highlight on a tab, so the eye finds where a revealed pane went. Skipped under reduced motion. */
export const flashTab = (dom: JaliDom, paneId: NodeId) =>
  flashLater(dom, () => dom.port.tab(dom.root(), paneId));

/** Focus pane `paneId`'s tab, if a strip shows one, without scrolling (its strip reveals it); says whether it did. */
export function focusTab(dom: JaliDom, paneId: NodeId): boolean {
  const el = dom.port.tab(dom.root(), paneId);
  el?.focus({ preventScroll: true });
  return !!el;
}
