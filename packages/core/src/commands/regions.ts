/**
 * F6 regions (WAI-ARIA APG window splitter, "F6: cycle through window panes"): F6 visits every pane on screen in
 * reading order, then the regions outside the panes, then wraps. Regions are the shelf (when shown) and anything the
 * host marks with `data-pane-region` (the review page's queue). Focus lands on the region's roving item
 * (`[tabindex="0"]`), else its first control, else the region itself. A region focus can't enter is passed over, so
 * F6 always goes on.
 */
import { focusInShelf, focusShelf, shownShelf } from "../dom/focus";
import type { JaliStore } from "../state/store";

/** Host regions in document order, on screen only. */
function hostRegions(root: ParentNode): HTMLElement[] {
  if (typeof document === "undefined") return [];
  return [...root.querySelectorAll<HTMLElement>("[data-pane-region]")].filter(
    (el) => el.getClientRects().length > 0,
  );
}

/** What a person can Tab to inside a region with no roving item: a toolbar of plain buttons and links. */
const FOCUSABLE =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** Focus into a host region; whether focus is now inside it (a region of no controls, with no tabindex, takes none). */
function focusRegion(el: HTMLElement): boolean {
  (
    el.querySelector<HTMLElement>('[tabindex="0"]') ??
    el.querySelector<HTMLElement>(FOCUSABLE) ??
    el
  ).focus();
  return el.contains(document.activeElement);
}

/** Try entering the next focusable stop from `start` moving by `step`; returns whether one took focus. */
function enterStop(stops: readonly { enter(): boolean }[], start: number, step: 1 | -1): boolean {
  for (let i = start; i >= 0 && i < stops.length; i += step) {
    if (stops[i]!.enter()) return true;
  }
  return false;
}

export function cycleRegions(store: JaliStore, back: boolean): void {
  const shelf = shownShelf(store.dom);
  const extra = hostRegions(store.dom.root());
  const stops: { el: HTMLElement; enter(): boolean }[] = [
    ...(shelf
      ? [
          {
            el: shelf,
            enter: () => {
              focusShelf(store.dom, shelf);
              store.announce(store.messages.announcements.shelf);
              return true;
            },
          },
        ]
      : []),
    ...extra.map((el) => ({ el, enter: () => focusRegion(el) })),
  ];
  const active = typeof document !== "undefined" ? document.activeElement : null;
  const inStop = stops.findIndex((r) =>
    r.el === shelf ? focusInShelf(r.el) : !!active && r.el.contains(active),
  );
  const step: 1 | -1 = back ? -1 : 1;
  if (inStop >= 0) {
    if (!enterStop(stops, inStop + step, step)) store.actions.focusEnd(back);
    return;
  }
  const { s, m } = store.snapshot();
  const list = store.env.docks?.order(s, store.env, m.flatVisible) ?? m.flatVisible;
  const at = list.indexOf(s.view.focused ?? "");
  if (
    stops.length &&
    at >= 0 &&
    (back ? at === 0 : at === list.length - 1) &&
    enterStop(stops, back ? stops.length - 1 : 0, step)
  )
    return;
  if (list.length === 1 && active === globalThis.document?.body) store.actions.focusEnd(back);
  else store.actions.focusCycle(step);
}
