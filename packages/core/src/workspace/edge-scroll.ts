/**
 * Scrolling a row that scrolls sideways while something is dragged near its edge, so a drag can reach a pane out of
 * view: Jali's pane drag uses it, and so can an app's own (Trips drags a day's stop to another day). Hold the pointer
 * within `EDGE` px of a strip's left or right edge and it scrolls that way, faster the closer the pointer is.
 *
 *   const edge = edgeScroll(jali, () => updateDropTarget());
 *   // on every pointermove: edge.move(e.clientX, e.clientY);  on drop or cancel: edge.stop();
 *
 * From its first move to its stop it is a gesture of the instance: the address isn't written meanwhile (it would be a
 * write per few frames), and is written once it stops, with where the strip came to rest.
 */
import type { AnyJali } from "../state/instance";
import { maxOffset } from "../layout/geometry/scroll";
import { storeOf } from "../state/instance";
import type { Rect, ScrollerBox } from "../layout/types";

/** How near a strip's edge, in px, the pointer starts it scrolling. */
const EDGE = 56;
/** The most it scrolls in a frame, at the very edge. */
const SPEED = 22;

/** The pointer is over the strip's rows, or beside its ends within `EDGE`. */
const near = (rect: Rect, x: number, y: number) =>
  !(y < rect.y || y > rect.y + rect.height || x < rect.x - EDGE || x > rect.x + rect.width + EDGE);

/** How hard the pointer pulls the strip: towards its start (negative) or its end, more the nearer the edge. */
function pullAt(rect: Rect, x: number): number {
  const fromLeft = x - rect.x,
    fromRight = rect.x + rect.width - x;
  if (fromLeft < EDGE) return -(EDGE - fromLeft) / EDGE;
  return fromRight < EDGE ? (EDGE - fromRight) / EDGE : 0;
}

export interface EdgeScroll {
  /** The pointer is here now (client coordinates). */
  move(clientX: number, clientY: number): void;
  /** The drag ended: stop scrolling, and say where the strip came to rest. */
  stop(): void;
}

export function edgeScroll(jali: AnyJali, onScroll?: () => void): EdgeScroll {
  const store = storeOf(jali);
  let at: { x: number; y: number } | null = null;
  let frame = 0;
  let steps = 0;
  /** The gesture's release, from the first move to the stop. */
  let release: (() => void) | null = null;
  /** The strip scrolled since its place was last told. */
  let moved: { strip: ScrollerBox; el: HTMLElement } | null = null;
  const tell = () => {
    if (!moved) return;
    const { strip, el } = moved;
    moved = null;
    const left = el.scrollLeft;
    store.actions.setScroll(strip.id, store.get().dir === "rtl" ? maxOffset(strip) - left : left);
  };

  /**
   * Where the panes' box sits on the page: a shown pane's place there, less its place in the layout. Not a pane in a
   * strip: the model hears where a strip is only once it rests, so mid-scroll its panes' places are behind. When every
   * shown pane is in a strip (the whole layout may be one), the panes' box itself, measured as a drop measures it.
   */
  const origin = () => {
    const m = store.model();
    const inStrip = new Set(m.content.scrollers.flatMap((s) => s.paneIds));
    for (const box of m.resolved.panes) {
      if (box.hidden || inStrip.has(box.id)) continue;
      const el = store.dom.pane(box.id);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      return { x: r.left - box.rect.x, y: r.top - box.rect.y };
    }
    const panes = store.dom.port.panes(store.dom.root(), null);
    if (!panes) return null;
    const r = panes.getBoundingClientRect();
    const { inset } = store.env.spacing;
    return { x: r.left + inset, y: r.top + inset };
  };

  /** The strip's scrolling element (Scroller in @jali/react). */
  const scrollerEl = (s: ScrollerBox) => {
    const pane = store.dom.pane(s.paneIds[0]!);
    return pane && store.dom.port.stripScroller(pane);
  };

  /**
   * The strip scrolled: keep the model roughly in step while the hold goes on (its drop highlight reads it), every few
   * frames rather than every one: the strip tells it exactly once it rests. A hold that moved on from another strip
   * says where that one came to rest first. Then the next frame.
   */
  const scrolled = (s: ScrollerBox, el: HTMLElement) => {
    if (moved && moved.strip.id !== s.id) tell();
    moved = { strip: s, el };
    if (++steps % 6 === 0) tell();
    onScroll?.();
    frame = requestAnimationFrame(step);
  };

  /** Scrolling it is the browser's work, and the strip tells the view state where it got to. Moving towards the edge
   *  the pointer is at, whichever way text runs. */
  const scrollStrip = (s: ScrollerBox, pull: number) => {
    if (!pull || maxOffset(s) <= 0) return;
    const el = scrollerEl(s);
    if (!el) return;
    const before = el.scrollLeft;
    el.scrollLeft = before + Math.max(-1, Math.min(1, pull)) * SPEED;
    if (Math.abs(el.scrollLeft - before) >= 0.5) scrolled(s, el);
  };

  const step = () => {
    frame = 0;
    const o = at && origin();
    if (!at || !o) return;
    const x = at.x - o.x,
      y = at.y - o.y;
    const s = [...store.model().resolved.scrollers].reverse().find((s) => near(s.rect, x, y));
    if (s) scrollStrip(s, pullAt(s.rect, x));
  };
  function stop() {
    at = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    // Where it came to rest, then the gesture ends: the address is written once, with it.
    tell();
    const done = release;
    release = null;
    done?.();
  }

  return {
    move(clientX, clientY) {
      at = { x: clientX, y: clientY };
      release ??= store.gesture(stop);
      if (!frame) frame = requestAnimationFrame(step);
    },
    stop,
  };
}
