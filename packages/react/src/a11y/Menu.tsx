import type { Direction } from "@jali/core";
import { activeElementOf, containsNode, eventTarget, portalTargetOf } from "@jali/core/adapter";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { createPortal } from "react-dom";
import { useStore } from "../state/context";
import { useUi } from "../state/select";

/** Where a menu opens: at a point (the pointer, or under a control); with `end`, `x` is where it ends, not starts. */
export interface MenuAt {
  x: number;
  y: number;
  end?: boolean;
  /** The height of the control the menu opens from: where the menu flips above `y`, it clears the control. */
  lift?: number;
}

export interface MenuProps extends HTMLAttributes<HTMLDivElement> {
  /** At a point, in the instance's layer, kept inside the window. Without one it renders where it is, placed by CSS. */
  at?: MenuAt;
  /** Esc closes with `true` (focus goes back to what opened it); Tab and a press outside with `false`. */
  onClose(refocus: boolean): void;
  /** The item that has focus as it opens. Default: the first. */
  initial?(items: HTMLElement[]): HTMLElement | undefined;
  /** The control that opens it: a press there is that control's toggle, not a press outside. */
  trigger?: RefObject<HTMLElement | null>;
}

/**
 * Where a menu opens from control `el`: under it (`gap` px below, 2 by default), at its start side, or with `end` at its
 * end side, lined up with that edge. `lift`: where there is no room below, it opens above the control instead.
 */
export function menuAt(
  el: Element,
  dir: Direction,
  o: { end?: boolean; gap?: number; lift?: boolean } = {},
): MenuAt {
  const r = el.getBoundingClientRect();
  // The end side is the right, or the left right to left.
  const right = !!o.end === (dir !== "rtl");
  return {
    x: right ? r.right : r.left,
    y: r.bottom + (o.gap ?? 2),
    ...(o.end ? { end: true } : {}),
    ...(o.lift ? { lift: r.height + 8 } : {}),
  };
}

/** Shift+F10 or the menu key: a menu from the keyboard. */
export const isMenuKey = (e: { key: string; shiftKey: boolean }) =>
  e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey);

/**
 * A menu's opener half: where it is open, and focus back to what opened it as it closes with `refocus` (Esc). The
 * opener is taken from the event that opened it, never from what has focus: Safari doesn't focus a button it is
 * clicked. Where it is gone (or was the page), focus goes to `fallback(at)` instead. `trigger` is the opener while the
 * menu is open, for a menu whose control toggles it (`<Menu trigger>`).
 */
export function useMenu<T extends MenuAt = MenuAt>(fallback?: (at: T) => HTMLElement | null) {
  const [at, setAt] = useState<T | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const shown = useRef<T | null>(null);
  const open = useCallback((where: T, opener: HTMLElement | null = null) => {
    trigger.current = opener;
    shown.current = where;
    setAt(where);
  }, []);
  const latest = useRef(fallback);
  latest.current = fallback;
  const close = useCallback((refocus: boolean) => {
    const back = trigger.current,
      was = shown.current;
    trigger.current = shown.current = null;
    setAt(null);
    if (!refocus) return;
    const to = back?.isConnected && back !== back.ownerDocument.body ? back : null;
    (to ?? (was ? latest.current?.(was) : null))?.focus({ preventScroll: true });
  }, []);
  return { at, open, close, trigger };
}

const ITEMS = '[role^="menuitem"]';
const menuItems = (el: HTMLElement | null) => [...(el?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];
// React passes events up its own tree, through the portal: the header the menu came from must never see them (a press
// would drag the pane, a double-click maximise it).
const stop = (e: SyntheticEvent) => e.stopPropagation();

/** A character typed with no modifier but Shift: type-ahead's. */
const isTyped = (e: KeyboardEvent) => e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;

/** Type-ahead (APG menu): the next item after `i` whose name starts with the character, else the first that does. */
function typeAhead(list: HTMLElement[], i: number, key: string): number {
  const k = key.toLowerCase();
  const starts = (el: HTMLElement) => !!el.textContent?.trim().toLowerCase().startsWith(k);
  const at = list.findIndex((el, n) => n > i && starts(el));
  return at < 0 ? list.findIndex(starts) : at;
}

/** ↓ ↑ move, wrapping (↑ with nothing focused goes to the last); Home and End go to the ends. From item `i` of `n`. */
const MOVES: Partial<Record<string, (i: number, n: number) => number>> = {
  ArrowDown: (i) => i + 1,
  ArrowUp: (i) => (i < 0 ? -1 : i - 1),
  Home: () => 0,
  End: (_, n) => n - 1,
};

/** A key in the menu: moves, chooses, closes or types ahead. Says whether the menu used it. */
function menuKey(e: KeyboardEvent, list: HTMLElement[], onClose: (refocus: boolean) => void) {
  const active = activeElementOf(e.currentTarget) as HTMLElement | null;
  const i = active ? list.indexOf(active) : -1;
  const go = (n: number) => list[(n + list.length) % list.length]?.focus();
  const move = MOVES[e.key];
  if (move) go(move(i, list.length));
  // Escape, and Tab too: the menu sits in the dialog layer, after everything else in the page, so Tab from it
  // would leave the instance. Focus goes back to what opened it, and the next Tab goes on from there.
  else if (e.key === "Escape" || e.key === "Tab") onClose(true);
  else if (e.key === "Enter" || e.key === " ") active?.click();
  else if (isTyped(e)) {
    const from = typeAhead(list, i, e.key);
    if (from >= 0) go(from);
  } else return false;
  return true;
}

/**
 * A menu (APG menu): focus goes in as it opens; ↓ ↑ move, wrapping, Home and End go to the ends; Enter or Space
 * chooses; Esc closes it and gives focus back; Tab or a press outside closes it. Its items are `role="menuitem"` (or
 * `menuitemcheckbox`) with `tabindex="-1"`. Keys used here are the menu's alone: nothing else in the app acts on them.
 */
export function Menu({ at, onClose, initial, trigger, style, children, ...rest }: MenuProps) {
  const store = useStore();
  const dir = useUi((s) => s.dir);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const initialRef = useRef(initial);
  initialRef.current = initial;

  const ax = at?.x,
    ay = at?.y,
    aEnd = at?.end,
    aLift = at?.lift;
  // At the point, kept inside the window: flipped to the other side of the point when it would cross an edge.
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || ax === undefined || ay === undefined) return;
    const { width, height } = el.getBoundingClientRect();
    const x = (dir === "rtl") !== !!aEnd ? ax - width : ax;
    const left = x + width > window.innerWidth - 8 ? ax - width : x;
    const top = ay + height > window.innerHeight - 8 ? ay - height - (aLift ?? 0) : ay;
    const l = Math.max(8, left),
      t = Math.max(8, top);
    setPos((p) => (p?.left === l && p.top === t ? p : { left: l, top: t }));
  }, [ax, ay, aEnd, aLift, dir]);
  // Focus goes in once, when the menu is where it shows.
  const ready = !at || !!pos;
  useEffect(() => {
    if (!ready) return;
    const all = menuItems(ref.current);
    (initialRef.current?.(all) ?? all[0])?.focus();
  }, [ready]);
  useEffect(() => {
    const off = (e: PointerEvent) => {
      const t = eventTarget(e) as Node | null;
      if (!containsNode(ref.current, t) && !containsNode(trigger?.current, t)) onClose(false);
    };
    document.addEventListener("pointerdown", off, true);
    return () => document.removeEventListener("pointerdown", off, true);
  }, [onClose, trigger]);

  const menu = (
    <div
      {...rest}
      ref={ref}
      role="menu"
      dir={dir}
      // Measured unseen before it is placed: transparent, not `visibility: hidden`. An app's reduced-motion reset
      // (`* { transition-duration: 0.01ms }`) makes visibility change a frame late, and focus can't go into a hidden
      // menu, so it would stay on the button that opened it.
      style={at ? (pos ?? { left: at.x, top: at.y, opacity: 0, pointerEvents: "none" }) : style}
      onPointerDown={stop}
      onMouseDown={stop}
      onClick={stop}
      onDoubleClick={stop}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (menuKey(e, menuItems(ref.current), onClose)) {
          e.preventDefault();
          e.nativeEvent.stopImmediatePropagation();
        }
      }}
    >
      {children}
    </div>
  );
  // Into the instance's layer, beside its dialogs, so tokens set around <JaliRoot> reach the menu too.
  return at ? createPortal(menu, store.dom.layer() ?? portalTargetOf(store.dom.root())) : menu;
}
