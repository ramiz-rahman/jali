/**
 * The dividers. The pointer drag is ours (`drag.ts`: pointer capture, one rAF per frame, direct DOM writes, one
 * commit on release); keys commit per keypress; double-click resets; the URL is written 120ms after the last change.
 */
import { memo, useContext, useState } from "react";
import type { Model, ScrollerBox } from "@jali/core/adapter";
import {
  paneDomId,
  dividerKey,
  isDividerDragging,
  startDividerDrag,
  geometryFor,
  can,
} from "@jali/core/adapter";
import { shallow, useDerived, useUi } from "../state/select";
import { useStore } from "../state/context";
import { LiveRectsContext } from "../pane/frame-context";
import { paintRect } from "../dom/attrs";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { Divider, dividerAria, type DividerLive } from "./Divider";

function setAriaNum(
  el: HTMLElement,
  attr: string,
  value: number | undefined,
  prev: number | undefined,
) {
  if (prev === value) return;
  if (value === undefined) el.removeAttribute(attr);
  else el.setAttribute(attr, String(value));
}

function paintDivider(entry: DividerLive, t: ReturnType<typeof useStore>["messages"]["panes"]) {
  const el = entry.el;
  if (!el) return;
  entry.paintedRect = paintRect(el, entry.g.divider.rect, entry.paintedRect);
  if (!entry.ariaDirty && entry.painted) return;
  entry.ariaDirty = false;
  const next = dividerAria(entry.g, t);
  const prev = entry.painted;
  setAriaNum(el, "aria-valuenow", next.now, prev?.now);
  setAriaNum(el, "aria-valuemin", next.min, prev?.min);
  setAriaNum(el, "aria-valuemax", next.max, prev?.max);
  entry.painted = next;
  if (prev?.text === next.text) return;
  el.setAttribute("aria-valuetext", next.text);
  paintTip(el, entry, next, t);
}

function paintTip(
  el: HTMLElement,
  entry: DividerLive,
  next: ReturnType<typeof dividerAria>,
  t: ReturnType<typeof useStore>["messages"]["panes"],
) {
  // Unfocused dividers only mount `.jali-divider-line`; skip querying `.jali-divider-tip`.
  if (el.childElementCount < 2) return;
  const tip = el.querySelector(".jali-divider-tip");
  if (tip?.firstChild && tip.lastChild) {
    tip.firstChild.textContent = t.dividerTip(entry.g.a.label, next.sizeA);
    tip.lastChild.textContent = t.dividerTip(entry.g.b.label, next.restB);
  }
}

const sameAriaInputs = (a: DividerLive["g"], b: DividerLive["g"]) =>
  a.a.size === b.a.size &&
  a.a.min === b.a.min &&
  a.divider.max === b.divider.max &&
  a.total === b.total &&
  a.a.label === b.a.label &&
  a.b.label === b.b.label;

function dividersFor(m: Model, strip?: ScrollerBox) {
  return strip
    ? // A row that scrolls draws its own dividers, inside it, at their place along its content.
      m.content.dividers.filter((d) =>
        d.neighbours?.every((side) => side.every((id) => strip.paneIds.includes(id))),
      )
    : m.resolved.dividers.filter((d) => !d.clip);
}

function setLive(entry: DividerLive, g: DividerLive["g"]) {
  if (!sameAriaInputs(entry.g, g)) entry.ariaDirty = true;
  entry.g = g;
}

function paintTiledDividers(
  m: Model,
  live: Map<string, DividerLive>,
  t: ReturnType<typeof useStore>["messages"]["panes"],
): boolean {
  const divs = m.resolved.dividers;
  if (live.size !== divs.length) return false;
  return divs.every((d) => {
    const entry = live.get(dividerKey(d));
    const g = entry?.el ? geometryFor(m, d, m.resolved, [entry.g.a.label, entry.g.b.label]) : null;
    if (!g || !entry) return false;
    setLive(entry, g);
    paintDivider(entry, t);
    return true;
  });
}

/**
 * The instance's dividers, or with `strip`, the ones inside that row that scrolls (drawn in it, by Scroller).
 * Memoised: pure tiled geometry resizes paint directly through `liveRects.paintDividers` without re-rendering.
 */
export const DividerLayer = /* @__PURE__ */ memo(
  function DividerLayer({
    resolved,
    strip,
  }: {
    resolved?: Model["resolved"];
    strip?: ScrollerBox;
  }) {
    const store = useStore();
    const liveRects = useContext(LiveRectsContext);
    const [live] = useState(() => new Map<string, DividerLive>());
    const m = useDerived(() => store.model(), Object.is, [store, resolved]);
    const zoomed = useUi((s) => s.view.zoomed);
    const rtl = useUi((s) => s.dir === "rtl");
    const dividers = dividersFor(m, strip);
    // A divider beside a pane the app doesn't let resize (`allow: { resize: false }`) isn't drawn: no handle.
    const stripId = strip?.id;
    const resizes = useDerived(
      () => {
        const cur = store.model();
        const box = stripId ? cur.content.scrollers.find((s) => s.id === stripId) : undefined;
        return dividersFor(cur, box).map((d) => can(store, "resetDivider", d.parentId, d.index).ok);
      },
      shallow,
      [store, stripId],
    );

    const activeKeys: string[] = [];
    const items = zoomed
      ? []
      : dividers.flatMap((d, i) => {
          if (!resizes[i]) return [];
          const g = geometryFor(m, d);
          if (!g) return [];
          const key = dividerKey(d);
          activeKeys.push(key);
          const controls = g.a.ids.map((id) => paneDomId(store.dom.id, id)).join(" ");
          const existing = live.get(key);
          if (existing) setLive(existing, g);
          else live.set(key, { g, el: null });
          return [{ d, g, key, controls }];
        });

    const t = store.messages.panes;
    useIsomorphicLayoutEffect(() => {
      const active = new Set(activeKeys);
      for (const key of activeKeys) {
        const entry = live.get(key);
        if (entry) paintDivider(entry, t);
      }
      for (const key of live.keys()) if (!active.has(key)) live.delete(key);
      if (!liveRects || strip) return;
      const paint = (nextM: Model) => paintTiledDividers(nextM, live, t);
      liveRects.paintDividers = paint;
      return () => {
        if (liveRects.paintDividers === paint) liveRects.paintDividers = undefined;
      };
    });

    if (zoomed) return null;
    const { actions } = store;
    return (
      <div className="jali-divider-layer">
        {items.map(({ d, g, key, controls }) => (
          <Divider
            key={key}
            g={g}
            controls={controls}
            rtl={rtl && g.axis === "row"}
            live={live}
            onDragStart={(e) => startDividerDrag(store, e, d.parentId, d.index)}
            setSizeA={(size) =>
              isDividerDragging(store.dom) || actions.setDividerSize(d.parentId, d.index, size)
            }
            onReset={() => actions.resetDivider(d.parentId, d.index)}
          />
        ))}
        {/* The line shown while dragging: drawn by drag.ts straight onto the DOM (reactDom.dividerLine), never by
            React. */}
        <div className="jali-divider-visual" data-testid="divider-preview" hidden aria-hidden>
          <span className="jali-divider-line" />
          <span className="jali-divider-tick" hidden />
        </div>
      </div>
    );
  },
  (a, b) => a.strip === b.strip && a.resolved === b.resolved,
);
