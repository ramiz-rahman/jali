import { floatsEn, allows, layout, type Feature, type JaliStore } from "@jali/core/adapter";
import type { Rect, Layout, NodeId } from "@jali/core";
import { type PointerEvent, type KeyboardEvent } from "react";
import { useStore } from "../state/context";
import { useUi, useDerived, useModelValue } from "../state/select";

type Box = Rect & { pane: NodeId };
type Mode = "move" | "resize";
const bound = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));
function clamp(
  rect: Rect,
  area: ReturnType<JaliStore["ctx"]>["fit"],
  tree: Layout,
  id: string,
): Rect {
  const node = layout.tree.find(tree.root, id);
  const kind = node?.type === "pane" ? area.kinds[node.ref.kind] : undefined;
  const width = bound(rect.width, Math.max(240, kind?.minWidth ?? 0), area.width);
  const height = bound(rect.height, Math.max(170, kind?.minHeight ?? 0), area.height);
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
function shift(id: string, from: Rect, mode: Mode, dx: number, dy: number, store: JaliStore) {
  const { x, y, width, height } = from;
  return clamp(
    mode === "move"
      ? { x: x + dx, y: y + dy, width, height }
      : { x, y, width: width + dx, height: height + dy },
    store.ctx().fit,
    store.get().layout,
    id,
  );
}
const arrows: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowUp: [0, -1],
  ArrowRight: [1, 0],
  ArrowDown: [0, 1],
};
function keyStep(e: KeyboardEvent, store: JaliStore, id: string, mode: Mode, box: Rect) {
  const delta = Object.hasOwn(arrows, e.key) ? arrows[e.key] : undefined;
  if (!delta || !allows(store.snapshot(), id, mode)) return;
  e.preventDefault();
  e.stopPropagation();
  const n = e.shiftKey ? 1 : 12;
  commit(store, id, store.get().layout, shift(id, box, mode, delta[0] * n, delta[1] * n, store));
}

function atEdge(frame: Element, event: globalThis.PointerEvent) {
  const bounds = frame.parentElement?.getBoundingClientRect();
  if (!bounds) return false;
  const { clientX: x, clientY: y } = event;
  return Math.min(x - bounds.left, bounds.right - x, y - bounds.top, bounds.bottom - y) <= 16;
}

function handleDrag(
  store: JaliStore,
  id: string,
  mode: Mode,
  box: Rect,
  e: PointerEvent<HTMLButtonElement>,
) {
  const el = e.currentTarget;
  const frame = store.dom.pane(id);
  if (!frame || e.button !== 0 || !e.isPrimary) return;
  const old = store.get().layout;
  const css = frame.style.cssText;
  const pointer = e.pointerId;
  const rect = (ev: globalThis.PointerEvent) =>
    shift(id, box, mode, ev.clientX - e.clientX, ev.clientY - e.clientY, store);
  const move = (ev: globalThis.PointerEvent) => {
    if (ev.pointerId !== pointer) return;
    const { x, y, width, height } = rect(ev);
    Object.assign(frame.style, {
      left: x + "px",
      top: y + "px",
      width: width + "px",
      height: height + "px",
    });
  };
  const finish = () => {
    el.onpointermove = el.onpointerup = el.onlostpointercapture = el.onpointercancel = null;
    window.removeEventListener("keydown", cancel, true);
    if (el.hasPointerCapture(pointer)) el.releasePointerCapture(pointer);
    frame.style.cssText = css;
    release();
  };
  const cancel = (event: globalThis.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      finish();
    }
  };
  const release = store.gesture(finish);
  el.setPointerCapture(pointer);
  el.onpointermove = move;
  el.onpointerup = (ev) => {
    if (ev.pointerId !== pointer) return;
    finish();
    if (old !== store.get().layout || !allows(store.snapshot(), id, mode)) return;
    if (mode === "move" && atEdge(frame, ev)) toggle(store, id, true);
    else commit(store, id, old, rect(ev));
  };
  el.onlostpointercapture = el.onpointercancel = finish;
  window.addEventListener("keydown", cancel, true);
}
function Handle({ mode, box }: { mode: Mode; box: Box }) {
  const store = useStore();
  const { pane } = box;
  const words = store.messages.floats;
  const label = words[mode];
  const title = useModelValue((m) => m.title(pane));
  const allowed = useDerived(() => allows(store.snapshot(), pane, mode), Object.is, [
    store,
    pane,
    mode,
  ]);
  const shown = () => clamp(box, store.ctx().fit, store.get().layout, pane);
  return (
    <button
      type="button"
      disabled={!allowed}
      aria-label={words.handle(label, title)}
      title={words.hint}
      onKeyDown={(e) => keyStep(e, store, pane, mode, shown())}
      onPointerDown={(e) => handleDrag(store, pane, mode, shown(), e)}
    >
      {label}
    </button>
  );
}
function FloatControls({ pane }: { pane: string }) {
  const store = useStore();
  const box = useUi((s) => s.layout.overlay?.floats?.find((f) => f.pane === pane));
  const page = useUi((s) => !!s.page);
  const phone = useModelValue((m) => m.onePane);
  const title = useModelValue((m) => m.title(pane));
  const allowed = useDerived(() => allows(store.snapshot(), pane, "move"), Object.is, [
    store,
    pane,
  ]);
  if (page) return null;
  if (!box && (!allowed || phone)) return null;
  const words = store.messages.floats;
  const action = box ? words.dock : words.float;
  return (
    <div className="jali-float-tools" data-no-drag="" data-floating={!!box} data-sheet={phone}>
      <button
        type="button"
        aria-label={words.label(action, title)}
        onClick={() => toggle(store, pane, !!box)}
      >
        {action}
      </button>
      {box && !phone ? (
        <>
          <Handle mode="move" box={box} />
          <Handle mode="resize" box={box} />
        </>
      ) : null}
    </div>
  );
}
