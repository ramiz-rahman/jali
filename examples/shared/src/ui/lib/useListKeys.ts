import type { KeyboardEvent } from "react";

/** Which way each key steps. */
const STEP: Record<string, 1 | -1> = { j: 1, ArrowDown: 1, k: -1, ArrowUp: -1 };

/** A list's J/K and ↑/↓: `move` to the next or previous item, within the list. Returns whether the key was its. */
export function useListKeys(total: number, current: number, move: (index: number) => void) {
  return (event: KeyboardEvent): boolean => {
    const step = STEP[event.key];
    // A modified key is a chord for someone else (⌘J, Ctrl+K …), never a list step.
    if (!step || event.metaKey || event.ctrlKey || event.altKey) return false;
    // From nowhere, either key starts at the top.
    const next = current < 0 ? 0 : current + step;
    if (total) move(Math.max(0, Math.min(total - 1, next)));
    event.preventDefault();
    return true;
  };
}
