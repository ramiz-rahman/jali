import type { NodeId, Rect } from "@jali/core";
import { dividerKey, STEP, STEP_BIG } from "@jali/core/adapter";
import { memo, useCallback, useState, type KeyboardEvent } from "react";
import { useStore } from "../state/context";

/** Live geometry & DOM handle for one divider, updated by `DividerLayer` without re-rendering unfocused dividers. */
export interface DividerLive {
  rect: Rect;
  sizeA: number;
  minA: number;
  maxA: number;
  total: number;
  labelA: string;
  labelB: string;
  el: HTMLDivElement | null;
  paintedRect?: Rect;
  painted?: DividerAria;
}

export interface DividerProps {
  parentId: NodeId;
  index: number;
  axis: "row" | "column";
  /** The divider's own gap rect (layout coords). */
  rect: Rect;
  /** First neighbour's size in px, its clamp range, and the usable length of the pair (gap excluded). */
  sizeA: number;
  minA: number;
  maxA: number;
  total: number;
  labelA: string;
  labelB: string;
  /** DOM ids of the pane regions before the divider, for aria-controls. */
  controls: string;
  /** The first neighbour is on the right (a row read right to left): ← grows it, → shrinks it. */
  rtl?: boolean;
  /** Live geometry map owned by `DividerLayer` for direct DOM updates and fresh keyboard values. */
  live?: Map<string, DividerLive>;
  /** Pointer down starts the drag (drag.ts); `setSizeA` resizes from the keyboard; `onReset` restores sizes. */
  onDragStart(e: React.PointerEvent<HTMLElement>): void;
  setSizeA(size: number): void;
  onReset(): void;
}

export interface DividerAria {
  now: number;
  min: number;
  max: number | undefined;
  sizeA: number;
  restB: number;
  text: string;
}

const dividerPct = (v: number, total: number) => Math.round((v / Math.max(1, total)) * 100);

export function dividerAria(
  g: Pick<DividerLive, "sizeA" | "minA" | "maxA" | "total" | "labelA" | "labelB">,
  t: ReturnType<typeof useStore>["messages"]["panes"],
): DividerAria {
  const sizeA = Math.round(g.sizeA);
  const restB = Math.round(g.total - g.sizeA);
  return {
    now: dividerPct(g.sizeA, g.total),
    min: dividerPct(g.minA, g.total),
    max: Number.isFinite(g.maxA) ? dividerPct(g.maxA, g.total) : undefined,
    sizeA,
    restB,
    text: t.dividerValue(g.labelA, sizeA, g.labelB, restB),
  };
}

function dividerTarget(
  e: KeyboardEvent<HTMLElement>,
  less: string,
  more: string,
  g: Pick<DividerLive, "sizeA" | "minA" | "maxA">,
): number | undefined {
  if (e.altKey || e.metaKey || e.ctrlKey) return undefined;
  const step = e.shiftKey ? STEP_BIG : STEP;
  if (e.key === less) return g.sizeA - step;
  if (e.key === more) return g.sizeA + step;
  if (e.key === "Home") return g.minA;
  // In a row that scrolls there is no end to move to (no maximum): End is left alone.
  return e.key === "End" && Number.isFinite(g.maxA) ? g.maxA : undefined;
}

function attachDivider(
  entry: DividerLive | undefined,
  node: HTMLDivElement | null,
  t: ReturnType<typeof useStore>["messages"]["panes"],
) {
  if (!entry) return;
  entry.el = node;
  if (!node) return;
  entry.paintedRect = entry.rect;
  entry.painted = dividerAria(entry, t);
}

/**
 * One APG window splitter, absolutely positioned in the gap. APG keys: arrows 16px, Shift 64px, Home/End; they commit
 * per keypress. Enter does nothing: a tuck would remove this divider from under focus.
 * Memoised on identity/labels: geometry-only changes are painted directly by `DividerLayer`.
 */
export const Divider = /* @__PURE__ */ memo(
  function Divider(p: DividerProps) {
    const [focused, setFocused] = useState(false);
    const row = p.axis === "row";
    const t = useStore().messages.panes;
    const key = dividerKey(p);
    const g = p.live?.get(key) ?? p;
    const setEl = useCallback(
      (node: HTMLDivElement | null) => attachDivider(p.live?.get(key), node, t),
      // `p.live` and `t` are stable for the instance; `key` identifies this divider.
      // oxlint-disable-next-line react/exhaustive-deps
      [p.live, key],
    );
    // The arrow that shrinks the first neighbour, and the one that grows it: the divider moves the way it points.
    const [less, more] = !row
      ? ["ArrowUp", "ArrowDown"]
      : p.rtl
        ? ["ArrowRight", "ArrowLeft"]
        : ["ArrowLeft", "ArrowRight"];
    const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
      const target = dividerTarget(e, less, more, p.live?.get(key) ?? p);
      if (target === undefined) return;
      e.preventDefault();
      p.setSizeA(target);
    };
    const aria = dividerAria(g, t);
    return (
      <div
        ref={setEl}
        className={`jali-divider jali-divider-${p.axis}`}
        data-divider={key}
        style={{
          position: "absolute",
          left: g.rect.x,
          top: g.rect.y,
          width: g.rect.width,
          height: g.rect.height,
        }}
        onPointerDown={p.onDragStart}
        onDoubleClick={(e) => {
          e.preventDefault();
          p.onReset();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={onKeyDown}
        role="separator"
        tabIndex={0}
        aria-orientation={row ? "vertical" : "horizontal"}
        aria-valuenow={aria.now}
        aria-valuemin={aria.min}
        // In a row that scrolls a divider has no upper bound (the content grows): it states none.
        aria-valuemax={aria.max}
        aria-valuetext={aria.text}
        aria-controls={p.controls}
        aria-label={t.divider(g.labelA, g.labelB)}
      >
        <span className="jali-divider-line" aria-hidden />
        {/* Keyboard-focus affordance: rendered lazily while focused (CSS-gated on :focus-visible). */}
        {focused ? (
          <>
            <span className="jali-divider-handle" aria-hidden />
            <span className="jali-divider-tip" aria-hidden>
              {t.dividerTip(g.labelA, aria.sizeA)}
              <i> | </i>
              {t.dividerTip(g.labelB, aria.restB)}
            </span>
          </>
        ) : null}
      </div>
    );
  },
  (a, b) =>
    a.parentId === b.parentId &&
    a.index === b.index &&
    a.axis === b.axis &&
    a.labelA === b.labelA &&
    a.labelB === b.labelB &&
    a.controls === b.controls &&
    a.rtl === b.rtl &&
    a.live === b.live,
);
