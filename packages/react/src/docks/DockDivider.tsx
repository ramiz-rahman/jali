import {
  paneDomId,
  paintRect,
  STEP,
  STEP_BIG,
  type DockDivider as DockDividerModel,
} from "@jali/core/adapter";
import { memo, type KeyboardEvent, type PointerEvent } from "react";
import { useStore } from "../state/context";
import { useUi } from "../state/select";
import { startPointerDrag } from "./drag";

interface Props {
  divider: DockDividerModel;
  inset: number;
}

const GROW_KEY: Record<DockDividerModel["edge"], string> = {
  left: "ArrowRight",
  right: "ArrowLeft",
  top: "ArrowDown",
  bottom: "ArrowUp",
};

const SHRINK_KEY: Record<DockDividerModel["edge"], string> = {
  left: "ArrowLeft",
  right: "ArrowRight",
  top: "ArrowUp",
  bottom: "ArrowDown",
};

function stepDelta(edge: DockDividerModel["edge"], key: string, step: number): number | null {
  if (key === GROW_KEY[edge]) return step;
  if (key === SHRINK_KEY[edge]) return -step;
  return null;
}

function dragDelta(edge: DockDividerModel["edge"], dx: number, dy: number): number {
  if (edge === "left") return dx;
  if (edge === "right") return -dx;
  if (edge === "top") return dy;
  return -dy;
}

/** APG window splitter separating a docked slot from the layout tree. */
export const DockDivider = /* @__PURE__ */ memo(function DockDivider({ divider, inset }: Props) {
  const store = useStore();
  const title = useUi(() => store.model().title(divider.dockId));
  const axis = divider.orientation === "vertical" ? "row" : "column";
  const size = store.messages.panes.dividerTip(title, Math.round(divider.value));
  // A divider at the left or right sizes the dock's width; at the top or bottom, its height.
  const resize = (px: number) =>
    store.jali.docks.resize(
      divider.dockId,
      divider.orientation === "vertical" ? { width: px } : { height: px },
    );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const startSize = divider.value;
    const target = e.currentTarget;
    target.setPointerCapture?.(e.pointerId);
    startPointerDrag(store, (ev) => {
      resize(startSize + dragDelta(divider.edge, ev.clientX - startX, ev.clientY - startY));
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const step = e.shiftKey ? STEP_BIG : STEP;
    const delta = stepDelta(divider.edge, e.key, step);
    const next =
      delta !== null
        ? divider.value + delta
        : e.key === "Home"
          ? divider.min
          : e.key === "End"
            ? divider.max
            : undefined;
    if (next === undefined) return;
    e.preventDefault();
    resize(next);
  };

  return (
    <div
      className={`jali-divider jali-divider-${axis} jali-dock-divider`}
      data-dock-divider={divider.edge}
      ref={(el) => {
        if (el && !el.style.length) {
          const r = divider.rect;
          paintRect(el, { ...r, x: inset + r.x, y: inset + r.y });
        }
      }}
      style={{
        left: inset + divider.rect.x,
        top: inset + divider.rect.y,
        width: divider.rect.width,
        height: divider.rect.height,
      }}
      role="separator"
      tabIndex={0}
      aria-orientation={divider.orientation}
      aria-label={store.messages.docks.resize(title)}
      aria-valuenow={divider.value}
      aria-valuemin={divider.min}
      aria-valuemax={divider.max}
      aria-valuetext={size}
      aria-controls={paneDomId(store.dom.id, divider.dockId)}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={(e) => {
        e.preventDefault();
        store.env.docks?.resetSize(store, divider.dockId);
      }}
    >
      {/* As a tiled divider: the line for the pointer, and for keyboard focus a capsule and the dock's size. */}
      <span className="jali-divider-line" aria-hidden />
      <span className="jali-divider-handle" aria-hidden />
      <span className="jali-divider-tip" aria-hidden>
        {size}
      </span>
    </div>
  );
});
