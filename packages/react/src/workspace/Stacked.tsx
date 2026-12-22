/**
 * Stacked view's parts (a portrait phone with `phone.stack`): the divider between the two panes, how much of the
 * height the top one takes, and whether the on-screen keyboard is up (then the focused pane shows alone, so a field
 * in the lower pane isn't under the keyboard).
 */
import { ownStyle } from "../dom/attrs";
import {
  paneDomId,
  stackSplit,
  watchKeyboard,
  type Hinge,
  type JaliStore,
  type ModelGeometry,
} from "@jali/core/adapter";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useModelValue } from "../state/select";
import { useStore } from "../state/context";

/** The heights the top pane snaps to, as a share of the stack. */
const SNAPS = [1 / 3, 1 / 2, 2 / 3];
const nearest = (r: number) =>
  SNAPS.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a), SNAPS[1]!);

/** Tells the store whether the on-screen keyboard (or anything else) takes a quarter or more of the window's height.
 *  Active only while stacked view without a fold is in play: avoids forcing layout reads on desktop resizes. */
export function useKeyboardUp(store: JaliStore, active: boolean): void {
  useEffect(() => {
    if (active) return watchKeyboard(store);
    if (store.get().keyboardUp) store.set({ keyboardUp: false });
  }, [store, active]);
}

/** The divider between the stacked panes: drag it, or use the arrow keys; it settles on a third, a half or two thirds. */
export function StackDivider({
  m,
  at,
  setRatio,
  height,
}: {
  m: ModelGeometry;
  /** Where it sits and the top pane's share it shows, from the same split as the frames (placement.ts). */
  at: { share: number; y: number; height: number };
  setRatio: (r: number) => void;
  /** The stack's height. */
  height: number;
}) {
  const store = useStore();
  const t = store.messages.panes;
  const pair = m.stacked!;
  const drag = useRef<{ startY: number; start: number } | null>(null);
  const [live, setLive] = useState<number | null>(null);
  const ratio = at.share;
  const shown = live ?? ratio;
  // The divider is the room between the panes, all of it and no more: it never covers either pane's rows. While
  // dragged, it follows the pointer ahead of the panes, which move when it settles.
  const { y, height: room } = live === null ? at : stackSplit(height, live, store.env.spacing.gap);
  const top = useModelValue((x) => x.title(pair.top));
  const bottom = useModelValue((x) => x.title(pair.bottom));
  // A step goes to the next stop the way the key says, from wherever the share is (it may sit between stops).
  const onKey = (e: KeyboardEvent) => {
    const next =
      e.key === "ArrowUp"
        ? (SNAPS.findLast((s) => s < ratio - 0.005) ?? SNAPS[0])
        : e.key === "ArrowDown"
          ? (SNAPS.find((s) => s > ratio + 0.005) ?? SNAPS.at(-1))
          : e.key === "Home"
            ? SNAPS[0]
            : e.key === "End"
              ? SNAPS.at(-1)
              : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setRatio(next);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    const r = drag.current.start + (e.clientY - drag.current.startY) / Math.max(1, height);
    setLive(Math.min(0.8, Math.max(0.2, r)));
  };
  // Released, it settles on the nearest stop; cancelled (the browser took the pointer), it goes back.
  const end = (e: PointerEvent) => {
    if (live !== null && e.type !== "pointercancel") setRatio(nearest(live));
    drag.current = null;
    setLive(null);
  };
  // The range holds every share it can show: the stops while at rest, as far as a drag goes while dragged.
  const now = Math.round(shown * 100);
  return (
    <div
      ref={ownStyle}
      className="jali-stack-divider"
      role="separator"
      aria-orientation="horizontal"
      aria-label={t.divider(top, bottom)}
      aria-controls={paneDomId(store.dom.id, pair.top)}
      aria-valuenow={now}
      aria-valuemin={Math.min(20, now)}
      aria-valuemax={Math.max(80, now)}
      aria-valuetext={t.stackValue(top, now)}
      tabIndex={0}
      data-dragging={live !== null || undefined}
      style={{ top: y, height: room }}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = { startY: e.clientY, start: ratio };
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}

/** A fold's hinge, drawn as a hairline where the halves meet (a seamless fold has no gap of its own). */
export function FoldLine({
  hinge,
  origin,
}: {
  hinge: Hinge;
  origin: { left: number; top: number };
}) {
  const row = hinge.axis === "row";
  const at = hinge.start + hinge.size / 2 - (row ? origin.left : origin.top);
  return (
    <div
      ref={ownStyle}
      className="jali-fold-line"
      aria-hidden
      style={
        row ? { left: at, top: 0, bottom: 0, width: 1 } : { top: at, left: 0, right: 0, height: 1 }
      }
    />
  );
}
