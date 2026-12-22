import { floatsEn, allows, layout, type Feature, type JaliStore } from "@jali/core/adapter";
import type { Rect, Layout, NodeId } from "@jali/core";
import { useEffect, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ICON } from "../icons/sized";
import { useStore } from "../state/context";
import { useUi, useDerived, useModelValue } from "../state/select";

/** What a drag or an arrow key does: moves the pane, or pulls the sides it names (`"ne"`: the top and the right). */
type Grab = "move" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
const SIDES: readonly Grab[] = ["n", "e", "s", "w", "ne", "nw", "sw"];
/** Phosphor's Browsers: one window over another. */
const ICON_PATH =
  "M216,40H72A16,16,0,0,0,56,56V72H40A16,16,0,0,0,24,88V200a16,16,0,0,0,16,16H184a16,16,0,0,0,16-16V184h16a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM184,88v16H40V88Zm0,112H40V120H184v80Zm32-32H200V88a16,16,0,0,0-16-16H72V56H216Z";
const bound = (value: number, min: number, max: number) =>
  Math.round(Math.max(min, Math.min(max, value)));
/** The smallest the pane may be. */
function least(kinds: ReturnType<JaliStore["ctx"]>["fit"]["kinds"], tree: Layout, id: NodeId) {
  const node = layout.tree.find(tree.root, id);
  const kind = node?.type === "pane" ? kinds[node.ref.kind] : undefined;
  return { width: Math.max(240, kind?.minWidth ?? 0), height: Math.max(170, kind?.minHeight ?? 0) };
}
function clamp(
  rect: Rect,
  area: ReturnType<JaliStore["ctx"]>["fit"],
  tree: Layout,
  id: string,
): Rect {
  const min = least(area.kinds, tree, id);
  const width = bound(rect.width, min.width, area.width);
  const height = bound(rect.height, min.height, area.height);
  return {
    width,
    height,
    x: bound(rect.x, 0, area.width - width),
    y: bound(rect.y, 0, area.height - height),
  };
}

/** Reserve the original tile with hide/show. Only the fitted projection changes. */
export function floats(): Feature {
  return {
    id: "floats",
    words: floatsEn,
    parts: { floatControls: FloatControls },
    services: {
      positionFloats(tree, view, ctx, boxes) {
        for (const f of tree.overlay?.floats ?? []) {
          // Replay keeps a slot if all remaining panes are hidden. Its float still owns that slot.
          if (!tree.overlay?.hidden?.includes(f.pane)) continue;
          const box = boxes.panes.find((b) => b.id === f.pane);
          if (!box) continue;
          box.hidden = view.zoomed && view.zoomed !== box.id ? "zoom" : undefined;
          box.rect = clamp(f, ctx.fit, tree, f.pane);
        }
      },
    },
  };
}

function commit(store: JaliStore, id: NodeId, tree: Layout, box?: Rect) {
  const { s, m, ctx } = store.snapshot();
  const overlay = tree.overlay;
  const rest = overlay?.floats?.filter((f) => f.pane !== id) ?? [];
  if (box) rest.push({ ...box, pane: id });
  const next = { ...tree };
  if (overlay) {
    next.overlay = { ...overlay };
    if (rest.length) next.overlay.floats = rest;
    else delete next.overlay.floats;
  }
  const view = layout.focus({ ...s.view, zoomed: undefined }, id, ctx);
  const msg = store.messages.floats.placed(m.title(id), box);
  store.apply({ op: "setLayout", layout: next, view, msg }, "setLayout");
}

function toggle(store: JaliStore, id: string, dock: boolean) {
  const { s, ctx } = store.snapshot();
  if (!dock && !allows(store.snapshot(), id, "move")) return;
  const result = (dock ? layout.show : layout.hide)(s.layout, s.view, id, ctx);
  if (!result.ok) {
    store.announce(store.messages.floats.last);
    return;
  }
  const offset = ((s.layout.overlay?.floats?.length ?? 0) % 5) * 32;
  const initial = clamp(
    { x: ctx.fit.width - 420 - offset, y: 32 + offset, width: 396, height: 348 },
    ctx.fit,
    s.layout,
    id,
  );
  commit(store, id, result.layout, dock ? undefined : initial);
  store.dom.pane(id)?.focus({ preventScroll: true });
}
/** One axis of a box with a side pulled by `d`: the other side stays, down to `min` and out to `room`. */
function pull(at: number, size: number, d: number, side: -1 | 0 | 1, min: number, room: number) {
  const end = at + size;
  if (side < 0) {
    const next = bound(size - d, min, end);
    return [end - next, next] as const;
  }
  return [at, side ? bound(size + d, min, room - at) : size] as const;
}
function shift(store: JaliStore, id: NodeId, from: Rect, grab: Grab, dx: number, dy: number): Rect {
  const { fit } = store.ctx();
  const tree = store.get().layout;
  if (grab === "move") return clamp({ ...from, x: from.x + dx, y: from.y + dy }, fit, tree, id);
  const min = least(fit.kinds, tree, id);
  const side = (back: string, on: string) => (grab.includes(back) ? -1 : grab.includes(on) ? 1 : 0);
  const [x, width] = pull(from.x, from.width, dx, side("w", "e"), min.width, fit.width);
  const [y, height] = pull(from.y, from.height, dy, side("n", "s"), min.height, fit.height);
  return { x, y, width, height };
}
const control = (grab: Grab) => (grab === "move" ? "move" : "resize");
const arrows: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowUp: [0, -1],
  ArrowRight: [1, 0],
  ArrowDown: [0, 1],
};
function keyStep(e: KeyboardEvent, store: JaliStore, id: NodeId, grab: Grab, box: Rect) {
  const delta = Object.hasOwn(arrows, e.key) ? arrows[e.key] : undefined;
  if (!delta || !allows(store.snapshot(), id, control(grab))) return;
  e.preventDefault();
  e.stopPropagation();
  const n = e.shiftKey ? 1 : 12;
  commit(store, id, store.get().layout, shift(store, id, box, grab, delta[0] * n, delta[1] * n));
}

/** The pointer is at the workspace's edge, or past it: let go there, the pane goes back to its place. */
function atEdge(frame: Element, { clientX: x, clientY: y }: PointerEvent) {
  const b = frame.parentElement!.getBoundingClientRect();
  return Math.min(x - b.left, b.right - x, y - b.top, b.bottom - y) <= 2;
}

/** A drag of `el`: the pane follows by direct writes, and one commit on release. A press that doesn't travel is a click
 *  (or half a double-click) and changes nothing. */
function startDrag(store: JaliStore, id: NodeId, grab: Grab, box: Rect, e: PointerEvent) {
  const el = e.currentTarget as HTMLElement;
  const frame = store.dom.pane(id);
  if (!frame || e.button !== 0 || !e.isPrimary || !allows(store.snapshot(), id, control(grab)))
    return;
  const old = store.get().layout;
  const css = frame.style.cssText;
  const { pointerId } = e;
  let travelled = false;
  const rect = (ev: PointerEvent) =>
    shift(store, id, box, grab, ev.clientX - e.clientX, ev.clientY - e.clientY);
  const finish = () => {
    stop.abort();
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    frame.style.cssText = css;
    delete frame.dataset.floatDrag;
    release();
  };
  const release = store.gesture(finish);
  const stop = new AbortController();
  const on = { signal: stop.signal };
  el.setPointerCapture(pointerId);
  el.addEventListener(
    "pointermove",
    (ev) => {
      if (ev.pointerId !== pointerId) return;
      travelled ||= Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 3;
      if (!travelled) return;
      const { x, y, width, height } = rect(ev);
      Object.assign(frame.style, {
        left: x + "px",
        top: y + "px",
        width: width + "px",
        height: height + "px",
      });
      frame.dataset.floatDrag = grab === "move" && atEdge(frame, ev) ? "dock" : control(grab);
    },
    on,
  );
  el.addEventListener(
    "pointerup",
    (ev) => {
      if (ev.pointerId !== pointerId) return;
      finish();
      if (!travelled || old !== store.get().layout) return;
      if (grab === "move" && atEdge(frame, ev)) toggle(store, id, true);
      else commit(store, id, old, rect(ev));
    },
    on,
  );
  el.addEventListener("lostpointercapture", finish, on);
  el.addEventListener("pointercancel", finish, on);
  window.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      finish();
    },
    { ...on, capture: true },
  );
}

/** A floating pane's handles, in its frame: its sides and corners for the pointer, and one button to move it and one to
 *  resize it for the keyboard, which show while they have focus. */
function Handles({ pane, box, title }: { pane: NodeId; box: Rect; title: string }) {
  const store = useStore();
  const words = store.messages.floats;
  const move = useDerived(() => allows(store.snapshot(), pane, "move"), Object.is, [store, pane]);
  const size = useDerived(() => allows(store.snapshot(), pane, "resize"), Object.is, [store, pane]);
  const shown = () => clamp(box, store.ctx().fit, store.get().layout, pane);
  const button = (mode: "move" | "resize", grab: Grab) => (
    <button
      type="button"
      className="jali-float-handle"
      data-grab={grab}
      aria-label={words.handle(words[mode], title)}
      title={words.hint}
      onKeyDown={(e) => keyStep(e, store, pane, grab, shown())}
      onPointerDown={(e) => startDrag(store, pane, grab, shown(), e.nativeEvent)}
    />
  );
  return (
    <>
      {size
        ? SIDES.map((grab) => (
            <span
              key={grab}
              className="jali-float-side"
              data-grab={grab}
              aria-hidden
              onPointerDown={(e) => startDrag(store, pane, grab, shown(), e.nativeEvent)}
            />
          ))
        : null}
      {move ? button("move", "move") : null}
      {size ? button("resize", "se") : null}
    </>
  );
}

/** The whole header moves a floating pane, as it moves a tile: heard first, so no tile's drag starts. */
function useHeaderDrag(frame: Element | null, pane: NodeId, box: Rect | undefined) {
  const store = useStore();
  useEffect(() => {
    const header = box && frame?.querySelector<HTMLElement>(":scope > .jali-pane-header");
    if (!header) return;
    const press = (e: PointerEvent) => {
      if ((e.target as Element).closest("button, input, textarea, select, a, [data-no-drag]"))
        return;
      e.stopPropagation();
      startDrag(store, pane, "move", clamp(box, store.ctx().fit, store.get().layout, pane), e);
    };
    header.addEventListener("pointerdown", press);
    return () => header.removeEventListener("pointerdown", press);
  }, [store, pane, box, frame]);
}

/** The Float button, where there is one: always on a floating pane, and on a tile that may move to float. */
function FloatControls({ pane }: { pane: NodeId }) {
  const store = useStore();
  const box = useUi((s) => s.layout.overlay?.floats?.find((f) => f.pane === pane));
  const page = useUi((s) => !!s.page);
  const phone = useModelValue((m) => m.onePane);
  const allowed = useDerived(() => allows(store.snapshot(), pane, "move"), Object.is, [
    store,
    pane,
  ]);
  if (page || (!box && (!allowed || phone))) return null;
  return <FloatButton pane={pane} box={box} phone={phone} />;
}

function FloatButton(props: { pane: NodeId; box: Rect | undefined; phone: boolean }) {
  const { pane, box, phone } = props;
  const store = useStore();
  const title = useModelValue((m) => m.title(pane));
  const [frame, setFrame] = useState<Element | null>(null);
  // A phone shows one pane at a time: a floating one waits there as a tile.
  const floating = phone ? undefined : box;
  useHeaderDrag(frame, pane, floating);
  const words = store.messages.floats;
  const action = box ? words.dock : words.float;
  return (
    <>
      <button
        type="button"
        ref={(el) => setFrame(el?.closest("[data-pane]") ?? null)}
        className="jali-icon-btn jali-pane-action jali-act-float"
        tabIndex={-1}
        aria-label={words.label(action, title)}
        aria-pressed={!!box}
        title={action}
        data-sheet={(box && phone) || undefined}
        onClick={() => toggle(store, pane, !!box)}
      >
        <svg
          width={ICON.header.size}
          height={ICON.header.size}
          className={ICON.header.className}
          viewBox="0 0 256 256"
          fill="currentColor"
          aria-hidden
        >
          <path d={ICON_PATH} />
        </svg>
      </button>
      {floating && frame
        ? createPortal(<Handles pane={pane} box={floating} title={title} />, frame)
        : null}
    </>
  );
}
