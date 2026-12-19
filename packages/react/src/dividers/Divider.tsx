import type { Rect } from "@jali/core";
import { dividerKey, STEP, STEP_BIG, type geometryFor } from "@jali/core/adapter";
import { memo, useCallback, useState, type KeyboardEvent } from "react";
import { useStore } from "../state/context";

type PairGeometry = NonNullable<ReturnType<typeof geometryFor>>;

/** Live geometry & DOM handle for one divider, updated by `DividerLayer` without re-rendering unfocused dividers. */
export interface DividerLive {
  g: PairGeometry;
  el: HTMLDivElement | null;
  paintedRect?: Rect;
  painted?: DividerAria;
  ariaDirty?: boolean;
}

export interface DividerProps {
  g: PairGeometry;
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

const pct = (v: number, total: number) => Math.round((v / Math.max(1, total)) * 100);

export function dividerAria(
  g: PairGeometry,
  t: ReturnType<typeof useStore>["messages"]["panes"],
): DividerAria {
  const sizeA = Math.round(g.a.size);
  const restB = Math.round(g.total - g.a.size);
  return {
    now: pct(g.a.size, g.total),
    min: pct(g.a.min, g.total),
    max: Number.isFinite(g.divider.max) ? pct(g.divider.max, g.total) : undefined,
    sizeA,
    restB,
    text: t.dividerValue(g.a.label, sizeA, g.b.label, restB),
  };
}

function dividerTarget(
  e: KeyboardEvent<HTMLElement>,
  less: string,
  more: string,
  g: PairGeometry,
): number | undefined {
  if (e.altKey || e.metaKey || e.ctrlKey) return undefined;
  const step = e.shiftKey ? STEP_BIG : STEP;
  if (e.key === less) return g.a.size - step;
  if (e.key === more) return g.a.size + step;
  if (e.key === "Home") return g.a.min;
  // In a row that scrolls there is no end to move to (no maximum): End is left alone.
  return e.key === "End" && Number.isFinite(g.divider.max) ? g.divider.max : undefined;
}

function attachDivider(
  entry: DividerLive | undefined,
  node: HTMLDivElement | null,
  t: ReturnType<typeof useStore>["messages"]["panes"],
) {
  if (!entry) return;
  entry.el = node;
  if (!node) return;
  entry.paintedRect = entry.g.divider.rect;
  entry.painted = dividerAria(entry.g, t);
  entry.ariaDirty = false;
}

/**
 * One APG window splitter, absolutely positioned in the gap. APG keys: arrows 16px, Shift 64px, Home/End; they commit
 * per keypress. Enter does nothing: a tuck would remove this divider from under focus.
 * Memoised on identity/labels: geometry-only changes are painted directly by `DividerLayer`.
 */
export const Divider = /* @__PURE__ */ memo(
  function Divider(p: DividerProps) {
    const [focused, setFocused] = useState(false);
    const t = useStore().messages.panes;
    const key = dividerKey(p.g.divider);
    const g = p.live?.get(key)?.g ?? p.g;
    const row = g.axis === "row";
    const r = g.divider.rect;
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
      const target = dividerTarget(e, less, more, p.live?.get(key)?.g ?? p.g);
      if (target === undefined) return;
      e.preventDefault();
      p.setSizeA(target);
    };
    const aria = dividerAria(g, t);
    return (
      <div
        ref={setEl}
        className={`jali-divider jali-divider-${g.axis}`}
        data-divider={key}
        style={{ position: "absolute", left: r.x, top: r.y, width: r.width, height: r.height }}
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
        aria-label={t.divider(g.a.label, g.b.label)}
      >
        <span className="jali-divider-line" aria-hidden />
        {/* Keyboard-focus affordance: rendered lazily while focused (CSS-gated on :focus-visible). */}
        {focused ? (
          <>
            <span className="jali-divider-handle" aria-hidden />
            <span className="jali-divider-tip" aria-hidden>
              {t.dividerTip(g.a.label, aria.sizeA)}
              <i> | </i>
              {t.dividerTip(g.b.label, aria.restB)}
            </span>
          </>
        ) : null}
      </div>
    );
  },
  (a, b) =>
    a.g.divider.parentId === b.g.divider.parentId &&
    a.g.divider.index === b.g.divider.index &&
    a.g.axis === b.g.axis &&
    a.g.a.label === b.g.a.label &&
    a.g.b.label === b.g.b.label &&
    a.controls === b.controls &&
    a.rtl === b.rtl &&
    a.live === b.live,
);
