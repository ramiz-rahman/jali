/**
 * The dividers. The pointer drag is ours (`drag.ts`: pointer capture, one rAF per frame, direct DOM writes, one
 * commit on release); keys commit per keypress; double-click resets; the URL is written 120ms after the last change.
 */
import { memo, useRef } from "react";
import type { Model, ScrollerBox } from "@jali/core/adapter";
import {
  paneDomId,
  dividerKey,
  isDividerDragging,
  startDividerDrag,
  geometryFor,
  can,
} from "@jali/core/adapter";
import { shallow, useDerived, useModel, useUi } from "../state/select";
import { useStore } from "../state/context";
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
  entry.paintedRect = paintRect(el, entry.rect, entry.paintedRect);
  const next = dividerAria(entry, t);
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
  const tip = el.querySelector(".jali-divider-tip");
  if (tip?.firstChild && tip.lastChild) {
    tip.firstChild.textContent = t.dividerTip(entry.labelA, next.sizeA);
    tip.lastChild.textContent = t.dividerTip(entry.labelB, next.restB);
  }
}

function dividersFor(m: Model, strip?: ScrollerBox) {
  return strip
    ? // A row that scrolls draws its own dividers, inside it, at their place along its content.
      m.content.dividers.filter((d) =>
        d.neighbours?.every((side) => side.every((id) => strip.paneIds.includes(id))),
      )
    : m.resolved.dividers.filter((d) => !d.clip);
}

/**
 * The instance's dividers, or with `strip`, the ones inside that row that scrolls (drawn in it, by Scroller).
 * Memoised: it reads the model itself, so the instance re-rendering (a drag's target changing) leaves it alone.
 */
export const DividerLayer = /* @__PURE__ */ memo(function DividerLayer({
  strip,
}: { strip?: ScrollerBox } = {}) {
  const store = useStore();
  const m = useModel();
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
  const liveRef = useRef<Map<string, DividerLive> | null>(null);
  if (!liveRef.current) liveRef.current = new Map();
  const live = liveRef.current;

  // Cache divider controls & side labels per (layout, titles, kindsVersion, stripId) so geometry-only resizes
  // skip rebuilding hundreds of pane titles and aria-controls strings on every resize.
  const titles = useUi((s) => s.titles);
  const kindsVersion = store.env.kinds.version();
  const metaCache = useRef<{
    layout: typeof m.layout | null;
    titles: typeof titles | null;
    kindsVersion: number;
    stripId: string | undefined;
    map: Map<string, { controls: string; labels: readonly [string, string] }>;
  }>({ layout: null, titles: null, kindsVersion: -1, stripId: undefined, map: new Map() });
  if (
    metaCache.current.layout !== m.layout ||
    metaCache.current.titles !== titles ||
    metaCache.current.kindsVersion !== kindsVersion ||
    metaCache.current.stripId !== stripId
  ) {
    metaCache.current = { layout: m.layout, titles, kindsVersion, stripId, map: new Map() };
  }
  const metaMap = metaCache.current.map;

  const activeKeys: string[] = [];
  const items = zoomed
    ? []
    : dividers.flatMap((d, i) => {
        if (!resizes[i]) return [];
        const key = dividerKey(d);
        const cached = metaMap.get(key);
        const g = geometryFor(m, d, m.resolved, cached?.labels);
        if (!g) return [];
        activeKeys.push(key);
        let controls: string;
        if (cached) {
          controls = cached.controls;
        } else {
          controls = g.a.ids.map((id) => paneDomId(store.dom.id, id)).join(" ");
          metaMap.set(key, { controls, labels: [g.a.label, g.b.label] });
        }
        const next = {
          rect: d.rect,
          sizeA: g.a.size,
          minA: g.a.min,
          maxA: g.divider.max,
          total: g.total,
          labelA: g.a.label,
          labelB: g.b.label,
        };
        const existing = live.get(key);
        if (existing) Object.assign(existing, next);
        else live.set(key, { ...next, el: null });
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
  });

  if (zoomed) return null;
  const { actions } = store;
  return (
    <div className="jali-divider-layer">
      {items.map(({ d, g, key, controls }) => (
        <Divider
          key={key}
          parentId={d.parentId}
          index={d.index}
          axis={g.axis}
          rect={d.rect}
          sizeA={g.a.size}
          minA={g.a.min}
          maxA={g.divider.max}
          total={g.total}
          labelA={g.a.label}
          labelB={g.b.label}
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
});
