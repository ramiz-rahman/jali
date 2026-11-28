/**
 * The lab's keys, said once. Jali's own keys all carry ⌘ or Ctrl, so bare keys are the content's.
 *
 *  - `listMove`: J and K move through every list, as in the rest of the lab. A list that draws its own rows (the
 *    packet list, the hops) also takes the arrows, Page Up and Down, Home and End; a CyberSpec list handles those
 *    itself.
 *  - `runKey`: a visual's own keys as a table (the bytes, the subnet map, the layers, the tuner).
 *  - `useAccordionKeys`: a list of heads that open one at a time (the probe's trace, its DNS console).
 */
import { useRef, type KeyboardEvent } from "react";

/** A key with no modifier: one the content may take. Shift is allowed only where it says so. */
export const bare = (e: KeyboardEvent, { shift = false } = {}) =>
  !e.metaKey && !e.ctrlKey && !e.altKey && (shift || !e.shiftKey);

/** Typing in a field inside the list's pane: its letters are text, not keys. */
const typing = (e: KeyboardEvent) =>
  e.target instanceof HTMLElement &&
  (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable);

/**
 * Where a list key moves the cursor: the new index, kept inside the list, or null when the key is not a list key.
 * `at` is -1 when nothing is selected yet. `rows: true` adds the arrows, paging and Home/End; `page` is how many
 * rows Page Up and Down move.
 */
export function listMove(
  e: KeyboardEvent,
  at: number,
  length: number,
  { rows = false, page = 10 }: { rows?: boolean; page?: number } = {},
): number | null {
  if (!bare(e) || typing(e) || length === 0) return null;
  const to = (() => {
    switch (e.key) {
      case "j":
        return at + 1;
      case "k":
        return at < 0 ? 0 : at - 1;
    }
    if (!rows) return null;
    switch (e.key) {
      case "ArrowDown":
        return at + 1;
      case "ArrowUp":
        return at < 0 ? 0 : at - 1;
      case "PageDown":
        return at + page;
      case "PageUp":
        return at - page;
      case "Home":
        return 0;
      case "End":
        return length - 1;
    }
    return null;
  })();
  return to === null ? null : Math.max(0, Math.min(length - 1, to));
}

/**
 * Runs the action `keys` has for the key pressed, and stops the key there. A key with ⌘, Ctrl or Alt is a chord for
 * Jali or the browser and is left alone, as is a key with no action, or whose action returns false because it means
 * nothing now (Escape with nothing locked). Shift is allowed.
 */
export function runKey(
  e: KeyboardEvent,
  keys: Readonly<Partial<Record<string, () => unknown>>>,
): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  const run = keys[e.key];
  if (!run || run() === false) return false;
  e.preventDefault();
  return true;
}

/**
 * Keys for a list of heads that open one at a time: Up, Down, Home and End move between the heads, taking the open
 * one along; Escape closes it and leaves focus on its head. Each head takes `headRef(id)` and `onKeyDown`.
 */
export function useAccordionKeys<Id extends string>(
  ids: readonly Id[],
  open: Id | undefined,
  setOpen: (id: Id | undefined) => void,
) {
  const heads = useRef(new Map<Id, HTMLElement>());
  const focus = (id: Id) => heads.current.get(id)?.focus();
  const headRef = (id: Id) => (el: HTMLElement | null) => {
    if (el) heads.current.set(id, el);
    else heads.current.delete(id);
  };
  const onKeyDown = (e: KeyboardEvent, id: Id) => {
    const at = ids.indexOf(id);
    const go = (i: number) => {
      const next = ids[Math.max(0, Math.min(ids.length - 1, i))];
      if (next === undefined) return false;
      if (open) setOpen(next);
      focus(next);
      return true;
    };
    runKey(e, {
      Escape: () => {
        if (!open) return false;
        setOpen(undefined);
        focus(id);
        return true;
      },
      ArrowDown: () => go(at + 1),
      ArrowUp: () => go(at - 1),
      Home: () => go(0),
      End: () => go(ids.length - 1),
    });
  };
  return { headRef, onKeyDown, focus };
}
