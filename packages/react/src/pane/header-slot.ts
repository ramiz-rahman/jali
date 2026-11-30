/**
 * The slot in a pane's header where its content puts its own controls (`useHeaderActions` or `<PaneHeaderActions>`):
 * controls from `useHeaderActions` render beside the content, in the pane's context, and are portalled into the header;
 * `<PaneHeaderActions>` portals its children straight from its call site so contexts created inside the pane reach them.
 */
import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Whether a node renders anything in the header (`null`, `undefined`, booleans, empty text, or arrays of them do not). */
export const hasHeaderContent = (node: ReactNode): boolean =>
  Array.isArray(node)
    ? node.some(hasHeaderContent)
    : node != null && typeof node !== "boolean" && node !== "";

/** Marks an owner that portals its own children at its call site (`<PaneHeaderActions>`). */
const PORTAL = Symbol("portal");

export interface HeaderSlotState {
  controls: ReactNode;
  el: HTMLElement | null;
  owner: number | null;
}

/**
 * One pane's header slot: the controls its content gave, the active owner's render order, and the element Jali places
 * them in. Each caller of `useHeaderActions` or `<PaneHeaderActions>` is an owner, named by its render order (`seq`,
 * as the other report hooks are): the slot shows the latest to render that has controls. Mounted together, a child
 * renders after its parent, so the innermost wins, as a title does; one mounted later is later still. An owner that
 * unmounts releases only its own, and the one before shows again.
 */
export interface HeaderSlot {
  /** Give `seq`'s controls (`null`: none). */
  set(seq: number, controls: ReactNode): void;
  /** Claim the slot for `seq` while `<PaneHeaderActions>` renders its own portal. */
  claim(seq: number): void;
  /** `seq` has gone: its controls or claim with it. */
  release(seq: number): void;
  /** The element in the header, as a callback ref. */
  target(el: HTMLElement | null): void;
  subscribe(fn: () => void): () => void;
  get(): HeaderSlotState;
}

export function createHeaderSlot(): HeaderSlot {
  let now: HeaderSlotState = { controls: null, el: null, owner: null };
  /** Each active owner's controls (or `PORTAL` for `<PaneHeaderActions>`), by its render order. */
  const owners = new Map<number, ReactNode | typeof PORTAL>();
  const subs = new Set<() => void>();
  const put = (next: Partial<HeaderSlotState>) => {
    const was = now;
    now = { ...now, ...next };
    if (was.controls !== now.controls || was.el !== now.el || was.owner !== now.owner)
      for (const fn of subs) fn();
  };
  const pick = (): Pick<HeaderSlotState, "controls" | "owner"> => {
    let owner = -1;
    for (const seq of owners.keys()) if (seq > owner) owner = seq;
    if (owner < 0) return { owner: null, controls: null };
    const value = owners.get(owner);
    return { owner, controls: value === PORTAL ? null : value };
  };
  return {
    set(seq, controls) {
      if (hasHeaderContent(controls)) owners.set(seq, controls);
      else owners.delete(seq);
      put(pick());
    },
    claim(seq) {
      owners.set(seq, PORTAL);
      put(pick());
    },
    release(seq) {
      owners.delete(seq);
      put(pick());
    },
    target: (el) => put({ el }),
    subscribe(fn) {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    get: () => now,
  };
}

/** Whether the pane's content has given controls: the header draws the slot only then, so an empty one adds no gap. */
export function useHasHeaderControls(slot: HeaderSlot): boolean {
  return useSyncExternalStore(
    slot.subscribe,
    () => slot.get().owner !== null,
    () => false,
  );
}

/**
 * The content's controls from `useHeaderActions`, portalled into the header. Rendered beside the content, inside the
 * pane's context, so the pane's hooks work in them (as do providers above `<JaliRoot>`); providers inside the kind's
 * component don't reach (use `<PaneHeaderActions>` for those).
 */
export function HeaderControls({ slot }: { slot: HeaderSlot }) {
  const { controls, el } = useSyncExternalStore(slot.subscribe, slot.get, slot.get);
  return el && controls != null ? createPortal(controls, el) : null;
}
