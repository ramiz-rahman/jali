/**
 * The instance's element in the page, measured into the store (`store.measure`): its usable size (minus the inset),
 * its reading direction and a fold across it; and whether the on-screen keyboard is up. An adapter calls these once
 * its element is attached, and calls the stop they return when it goes.
 */
import { listen as onWindow } from "../dom/listen";
import type { JaliStore } from "../state/store";
import { hingeOf } from "../present/stack";
import { directionOf, watchDirection } from "./direction";
import { observeResize } from "./resize";
import { devMessage } from "../dev-message";

// Development checks test the literal, so a production build drops them and their messages (dev.ts).
declare const process: { env: { NODE_ENV?: string } };

/** What `watchMeasure` can be told: `held` (hydration wait) and `onResize` (called before a non-initial resize). */
export interface MeasureOptions {
  held?: { whenReady(then: () => void): () => void };
  onResize?: () => void;
}

/**
 * The instance's usable size follows the element, and so does its reading direction (an ancestor's `dir`, read again
 * when any `dir` on the page changes), unless the instance was given one, and a fold across it, from the browser's
 * viewport segments (Chrome and Edge 138 and later; none elsewhere). Returns the stop.
 */
const segmentsOf = () =>
  (window as { viewport?: { segments?: DOMRect[] | null } }).viewport?.segments;

const hingeFor = (el: HTMLElement) => {
  const s = segmentsOf();
  return s?.length ? hingeOf(s, el.getBoundingClientRect()) : undefined;
};

export function watchMeasure(store: JaliStore, el: HTMLElement, o: MeasureOptions = {}) {
  const { inset } = store.env.spacing;
  let held = !!o.held;
  let dir = directionOf(store.env.dir, el);
  const dim = (px: number) => Math.max(0, Math.floor(px - inset * 2));
  let lastW = -1;
  let lastH = -1;
  let raf = 0;
  const cancelFrame = () => {
    if (!raf) return;
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const didResize = (w: number, h: number) =>
    Math.min(lastW, lastH, w, h) > 0 && (w !== lastW || h !== lastH);
  const measure = () => {
    cancelFrame();
    if (held) return;
    const m = store.env.docks?.measured(el, store.model().docks, inset);
    const w = el.clientWidth,
      h = el.clientHeight;
    if (didResize(w, h)) o.onResize?.();
    lastW = w;
    lastH = h;
    store.measure({
      area: m?.area ?? { width: dim(lastW), height: dim(lastH) },
      ...(m?.layoutBox && { layoutBox: m.layoutBox }),
      dir,
      hinge: hingeFor(el),
    });
  };
  const onDirection = () => {
    dir = directionOf(store.env.dir, el);
    measure();
  };
  const cancelHold = o.held?.whenReady(() => {
    held = false;
    onDirection();
  });
  measure();
  try {
    if (process.env.NODE_ENV !== "production" && el.clientWidth > 0 && el.clientHeight === 0)
      console.warn(
        devMessage(
          "J103",
          "the panes measure 0 pixels high, so every pane is collapsed. Give <JaliRoot> (or the element around " +
            "<JaliView />) a height, or make it a flex or grid cell that has one",
        ),
        el,
      );
  } catch {
    /* no `process`: production */
  }
  // Keep window.resize driving viewport resizes in step 1 of the frame (before layout and ResizeObserver) so window
  // resizes paint in the same frame without triggering ResizeObserver loop errors. When ResizeObserver fires for a
  // container resize without a window resize, defer out of the observer delivery via requestAnimationFrame so a
  // commit that resizes observed elements never trips Chromium's undelivered-notifications error (#213).
  const offResize = onWindow(window, "resize", measure);
  // Compare client dimensions on both sides. A border can shrink the usable area without
  // changing the border box. Docks and viewport folds also depend on other geometry.
  const unchanged = () =>
    !store.env.docks &&
    (segmentsOf()?.length ?? 0) <= 1 &&
    el.clientWidth === lastW &&
    el.clientHeight === lastH;
  const onObserved = () => {
    if (raf || held || unchanged()) return;
    if (typeof requestAnimationFrame !== "function") return measure();
    raf = requestAnimationFrame(() => {
      raf = 0;
      measure();
    });
  };
  // A fold that turns from book to tabletop changes the segments alone: their media queries say so.
  const stops = [
    cancelHold,
    cancelFrame,
    typeof ResizeObserver !== "undefined" ? observeResize(el, onObserved) : undefined,
    watchDirection(onDirection, el),
    offResize,
    ...[
      (navigator as { devicePosture?: EventTarget }).devicePosture,
      ...["horizontal", "vertical"].map((a) => window.matchMedia?.(`(${a}-viewport-segments: 2)`)),
    ].map((t) => t && onWindow(t, "change", measure)),
  ];
  return () => stops.forEach((s) => s?.());
}

/** Tells the store whether the on-screen keyboard (or anything else) takes a quarter or more of the window's height,
 *  as it changes. Returns the stop. */
export function watchKeyboard(store: JaliStore): () => void {
  const vv = globalThis.visualViewport;
  if (!vv) return () => {};
  const check = () => {
    const keyboardUp = vv.height < window.innerHeight * 0.75;
    if (!!store.get().keyboardUp !== keyboardUp) store.set({ keyboardUp });
  };
  check();
  return onWindow(vv, "resize", check);
}
