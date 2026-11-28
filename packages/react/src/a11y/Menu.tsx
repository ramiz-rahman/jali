import {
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

const ITEMS = '[role^="menuitem"]';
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
  const i = list.indexOf(document.activeElement as HTMLElement);
  const go = (n: number) => list[(n + list.length) % list.length]?.focus();
  const move = MOVES[e.key];
  if (move) go(move(i, list.length));
  // Escape, and Tab too: the menu sits in the dialog layer, after everything else in the page, so Tab from it
  // would leave the instance. Focus goes back to what opened it, and the next Tab goes on from there.
  else if (e.key === "Escape" || e.key === "Tab") onClose(true);
  else if (e.key === "Enter" || e.key === " ") (document.activeElement as HTMLElement)?.click();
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
  const items = () => [...(ref.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];

  // At the point, kept inside the window: flipped to the other side of the point when it would cross an edge.
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || !at) return;
    const { width, height } = el.getBoundingClientRect();
    const x = (dir === "rtl") !== !!at.end ? at.x - width : at.x;
    const left = x + width > window.innerWidth - 8 ? at.x - width : x;
    const top = at.y + height > window.innerHeight - 8 ? at.y - height - (at.lift ?? 0) : at.y;
    const l = Math.max(8, left),
      t = Math.max(8, top);
    setPos((p) => (p?.left === l && p.top === t ? p : { left: l, top: t }));
  }, [at?.x, at?.y, at?.end, dir]); // eslint-disable-line react-hooks/exhaustive-deps
  // Focus goes in once, when the menu is where it shows.
  const ready = !at || !!pos;
  useEffect(() => {
    if (!ready) return;
    const all = items();
    (initial?.(all) ?? all[0])?.focus();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const off = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !trigger?.current?.contains(t)) onClose(false);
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
        if (menuKey(e, items(), onClose)) {
          e.preventDefault();
          e.nativeEvent.stopImmediatePropagation();
        }
      }}
    >
      {children}
    </div>
  );
  // Into the instance's layer, beside its dialogs, so tokens set around <JaliRoot> reach the menu too.
  return at ? createPortal(menu, store.dom.layer() ?? document.body) : menu;
}
