import { trackDrag } from "./listeners";
/**
 * Divider pointer drag: presentation separate from the model (Rex).
 *
 * Pointer down captures the pointer and snapshots the committed layout. Each animation frame (at most one per frame)
 * turns the pointer into the first neighbour's size (clamped at both minimums, centre snap in at 4px, out at 8px),
 * asks the layout for the layout that size gives, resolves it, and writes the result straight onto the DOM:
 * the affected pane frames' left/top/width/height, and the accent drag line. No React state changes during the drag.
 * Pointer up commits that same layout object once, so the committed rects equal the last preview exactly; the URL is
 * written 120ms later (history "debounce"). Heavy panes hold their content at its pre-drag size and reflow on release.
 */
import * as core from "../layout/engine";
import type { Layout, NodeId, PaneBox, Rect } from "../layout/types";
import type { JaliStore } from "../state/store";
import type { JaliDom } from "../dom/scope";
import { clampSize, dividerKey, geometryFor, snap } from "../present/divider-sizes";
import { sameRect } from "../state/equal";

/** True while a divider is dragged by pointer in this instance (keyboard resizes wait). */
export const isDividerDragging = (dom: Pick<JaliDom, "dragging">) => {
  const d = dom.dragging();
  return d === "row" || d === "column";
};

/** Writes `r` onto `el.style` when it differs from `prev`, returning the painted rect. */
export function paintRect(el: HTMLElement, r: Rect, prev?: Rect): Rect {
  if (sameRect(prev, r)) return prev!;
  const s = el.style;
  if (!prev || prev.x !== r.x) s.left = `${r.x}px`;
  if (!prev || prev.y !== r.y) s.top = `${r.y}px`;
  if (!prev || prev.width !== r.width) s.width = `${r.width}px`;
  if (!prev || prev.height !== r.height) s.height = `${r.height}px`;
  return r;
}

type DownEvent = {
  pointerId: number;
  button: number;
  clientX: number;
  clientY: number;
  currentTarget: EventTarget | null;
};
type Resolved = ReturnType<JaliStore["model"]>["content"];

/** The divider a pointer down starts on, as drawn: a row that scrolls draws its panes at their place along its content,
 *  unscrolled. Nothing when the drag can't start (another button, a drag already going, a maximised pane). */
function dividerAt(store: JaliStore, e: DownEvent, parentId: NodeId, index: number) {
  if (e.button !== 0 || store.dom.dragging()) return undefined;
  const sepEl = e.currentTarget as HTMLElement | null;
  if (!sepEl || store.get().view.zoomed) return undefined;
  const m0 = store.model(),
    r0 = m0.content;
  const d0 = r0.dividers.find((d) => d.parentId === parentId && d.index === index);
  const g0 = d0 && geometryFor(m0, d0, r0);
  return d0 && g0 ? { sepEl, r0, d0, g0 } : undefined;
}

interface PaneSlot {
  before: PaneBox;
  el: HTMLElement;
  painted?: Rect;
  hidden: boolean;
  dirty?: boolean;
}
interface DividerSlot {
  before: Rect;
  el: HTMLElement;
  painted?: Rect;
  dirty?: boolean;
}

/** What a drag draws on: the elements it owns, looked up once, and those it has written. */
interface Canvas {
  /** The dragged divider's key: its drag line follows it. */
  dragged: string;
  /** The drag line, once the drag has started. */
  line?: ReturnType<JaliStore["dom"]["port"]["dividerLine"]>;
  panes: Map<string, PaneSlot>;
  dividers: Map<string, DividerSlot>;
  /** Rows that scroll: their windows (and the content inside) move with a divider beside them. */
  strips: Map<string, { frame: HTMLElement; content: HTMLElement | null; fp?: Rect; cp?: Rect }>;
  dirty: boolean;
}

function canvasOf(store: JaliStore, r0: Resolved, dragged: string): Canvas {
  const panes = new Map<string, PaneSlot>();
  for (const b of r0.panes) {
    const el = store.dom.pane(b.id);
    if (el) panes.set(b.id, { before: b, el, hidden: !!b.hidden });
  }
  const { port } = store.dom;
  const dividerEls = new Map(port.dividers(store.dom.root()));
  const dividers = new Map<string, DividerSlot>();
  for (const d of r0.dividers) {
    const k = dividerKey(d),
      el = dividerEls.get(k);
    if (el) dividers.set(k, { before: d.rect, el });
  }
  const strips: Canvas["strips"] = new Map();
  for (const [id, frame, content] of port.strips(store.dom.root()))
    strips.set(id, { frame, content });
  return {
    dragged,
    panes,
    dividers,
    strips,
    dirty: false,
  };
}

/** Heavy panes hold their content at its current size while frames resize around them. */
export function holdHeavyPanes(
  store: JaliStore,
  ids: Iterable<NodeId>,
  elOf: (id: NodeId) => HTMLElement | null | undefined = (id) => store.dom.pane(id),
): (() => void)[] {
  const m = store.model();
  const held: (() => void)[] = [];
  for (const id of ids) {
    const node = m.pane(id);
    const el = node && store.env.kinds.get(node.ref.kind)?.holdWhileResizing && elOf(id);
    const stop = el && store.dom.port.hold(el);
    if (stop) held.push(stop);
  }
  return held;
}

/** Pane frames: only the ones whose box differs from the committed one (plus any written earlier, to restore them). */
function paintPanes(c: Canvas, r: Resolved): void {
  for (const b of r.panes) {
    const slot = c.panes.get(b.id);
    if (!slot) continue;
    const hide = !!b.hidden;
    if (
      !slot.dirty &&
      !!slot.before.hidden === hide &&
      (hide || sameRect(slot.before.rect, b.rect))
    )
      continue;
    slot.painted = paintRect(slot.el, b.rect, slot.painted);
    if (slot.hidden !== hide) {
      slot.el.style.display = hide ? "none" : "";
      slot.hidden = hide;
    }
    slot.dirty = c.dirty = true;
  }
}

/** Dividers inside the neighbours (and the line we drag) follow the same resolve. */
function paintDividers(c: Canvas, r: Resolved): void {
  for (const d of r.dividers) {
    const k = dividerKey(d);
    if (k === c.dragged) {
      c.line?.place(d.rect);
      continue;
    }
    const slot = c.dividers.get(k);
    if (!slot || (!slot.dirty && sameRect(slot.before, d.rect))) continue;
    slot.painted = paintRect(slot.el, d.rect, slot.painted);
    slot.dirty = c.dirty = true;
  }
}

function paintStrips(c: Canvas, r: Resolved): void {
  for (const s of r.scrollers) {
    const strip = c.strips.get(s.id);
    if (!strip?.frame || !strip.content) continue;
    strip.fp = paintRect(strip.frame, s.rect, strip.fp);
    strip.cp = paintRect(
      strip.content,
      {
        x: -s.rect.x,
        y: -s.rect.y,
        width: s.rect.x + s.contentWidth,
        height: s.rect.y + s.rect.height,
      },
      strip.cp,
    );
  }
}

/** Draw `r` on the elements the drag owns: the ones whose box differs from the committed one, and any written
 *  before (so a frame moved back is put back). */
function paint(c: Canvas, r: Resolved): void {
  paintPanes(c, r);
  paintDividers(c, r);
  paintStrips(c, r);
}

/** The adapter draws the drag line (`DomPort.dividerLine`); the divider is `e.currentTarget`. */
export function startDividerDrag(
  store: JaliStore,
  e: {
    pointerId: number;
    button: number;
    clientX: number;
    clientY: number;
    currentTarget: EventTarget | null;
  },
  parentId: NodeId,
  index: number,
) {
  const at = dividerAt(store, e, parentId, index);
  if (!at) return;
  const { sepEl, r0, d0, g0 } = at;
  const ctx0 = store.ctx();
  const { layout: layout0, view: view0 } = store.get();
  const row = g0.axis === "row";
  // The pointer moves on screen; the size is the first neighbour's, which right to left is the one on the right.
  const sign = row && ctx0.dir === "rtl" ? -1 : 1;
  const start = row ? e.clientX : e.clientY;
  const min = g0.a.min,
    max = g0.divider.max,
    centre = g0.total / 2;
  const centreOk = centre >= min && centre <= max;

  try {
    sepEl.setPointerCapture(e.pointerId);
  } catch {
    /* synthetic events have no active pointer */
  }

  const c = canvasOf(store, r0, dividerKey(d0));
  const held = holdHeavyPanes(store, [...g0.a.ids, ...g0.b.ids], (id) => {
    const slot = c.panes.get(id);
    return slot && !slot.before.hidden ? slot.el : null;
  });
  store.dom.setDragging(g0.axis, sepEl);
  c.line = store.dom.port.dividerLine(sepEl);
  c.line?.show(g0.axis, d0.rect);

  let pointer = start;
  let snapped = false;
  let shownSnapped = false;
  let shownSize = g0.a.size;
  let preview: Layout = layout0;
  // Subtree-only preview for plain splits: draws only the two adjacent subtrees per frame and builds `preview` once on release.
  const fast = core.dividerPreview(layout0, ctx0, d0);
  let raf = 0;

  /** The first neighbour's size for the pointer: clamped at both minimums, and snapped to the centre. */
  const sizeNow = () => {
    const size = clampSize(g0.a.size + sign * (pointer - start), min, max);
    if (!centreOk) {
      snapped = false;
      return size;
    }
    const s = snap(size, centre, snapped);
    snapped = s.snapped;
    return snapped ? s.size : size;
  };
  const resize = (delta: number) =>
    Math.abs(delta) < 0.01
      ? layout0
      : core.resizeDivider(layout0, parentId, index, delta, ctx0, r0);
  const render = () => {
    raf = 0;
    const size = sizeNow();
    if (snapped !== shownSnapped) c.line?.snap((shownSnapped = snapped));
    if (Math.abs(size - shownSize) < 0.01) return;
    shownSize = size;
    const delta = size - g0.a.size;
    if (fast) return paint(c, Math.abs(delta) < 0.01 ? r0 : fast(size));
    preview = resize(delta);
    paint(c, preview === layout0 ? r0 : core.resolve(preview, view0, ctx0));
  };

  // Only the pointer that started the drag moves or ends it: a second finger never takes it over or drops it.
  const mine = (ev: PointerEvent) => ev.pointerId === e.pointerId;
  const onMove = (ev: PointerEvent) => {
    if (!mine(ev)) return;
    pointer = row ? ev.clientX : ev.clientY;
    if (!raf) raf = requestAnimationFrame(render);
  };

  const commitPreview = () => {
    const next = fast ? resize(shownSize - g0.a.size) : preview;
    return (
      next !== layout0 &&
      store.get().layout === layout0 &&
      store.actions.commitDividerDrag(next, parentId, index).ok
    );
  };

  /** The last frame drawn and the pointer let go: the line, the held panes and the commit. Whether the commit landed. */
  const land = (commitIt: boolean) => {
    if (!commitIt) {
      pointer = start;
      snapped = false;
    }
    render(); // flush the last pointer position, so the commit equals what was last shown
    try {
      sepEl.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    store.dom.setDragging(null, sepEl);
    c.line?.hide();
    for (const release of held) release();
    // One commit, one URL write (120ms after the drag settles, once the gesture ends). React re-renders only the
    // frames whose rect changed, with the values already on screen.
    return commitIt && commitPreview();
  };
  let done = false;
  let disown = () => {};
  const finish = (commitIt: boolean) => {
    if (done) return;
    done = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    // Whatever throws on the way (the adapter's line, a held pane's release, the commit), the listeners go and the
    // gesture ends, or the address would stay unwritten for good.
    let landed = false;
    try {
      landed = land(commitIt);
    } finally {
      stopTracking();
      sepEl.removeEventListener("lostpointercapture", onUp);
      disown();
    }
    // The drag owns what it previewed until its commit lands. Refused (the app's allow changed its mind), cancelled,
    // or overtaken by another layout, those elements go back to the geometry committed now: nothing re-renders them,
    // since the committed rects didn't change.
    if (!landed && c.dirty) paint(c, store.model().content);
  };
  const onUp = (ev: PointerEvent) => mine(ev) && finish(true);
  const onCancel = (ev: PointerEvent) => mine(ev) && finish(false);
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    finish(false);
  };

  // On the window, so the drag still follows and ends where the divider couldn't capture the pointer (a captured
  // pointer's events reach the window too).
  const stopTracking = trackDrag(onMove, onUp, onCancel, onKey);
  sepEl.addEventListener("lostpointercapture", onUp);
  // The drag belongs to the instance: stopping or destroying it mid-drag cancels the drag, as Escape would, so its
  // listeners, the held content and the page's resize cursor never outlive it.
  disown = store.gesture(() => finish(false));
}
