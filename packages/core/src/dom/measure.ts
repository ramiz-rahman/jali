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

/** What `watchMeasure` can be told: `held`, an instance that hydrates a server's HTML, whose measuring waits for
 *  `whenReady` (its panes' boundaries hydrated), then measures at once; `flush`, optional synchronous commit wrapper
 *  (e.g. React's `flushSync`) used on ResizeObserver callbacks so downstream observers run in the same frame. */
export interface MeasureOptions {
  held?: { whenReady(then: () => void): () => void };
  flush?: (fn: () => void) => void;
}

/**
 * The instance's usable size follows the element, and so does its reading direction (an ancestor's `dir`, read again
 * when any `dir` on the page changes), unless the instance was given one, and a fold across it, from the browser's
 * viewport segments (Chrome and Edge 138 and later; none elsewhere). Returns the stop.
 */
const segmentsOf = () =>
  (window as { viewport?: { segments?: DOMRect[] | null } }).viewport?.segments;

export function watchMeasure(store: JaliStore, el: HTMLElement, o: MeasureOptions = {}) {
  const { inset } = store.env.spacing;
  let held = !!o.held;
  let dir = directionOf(store.env.dir, el);
  const dim = (px: number) => Math.max(0, Math.floor(px - inset * 2));
  const measure = () => {
    if (held) return;
    const m = store.env.docks?.measured(el, store.model().docks, inset);
    const segments = segmentsOf();
    store.measure({
      area: m?.area ?? { width: dim(el.clientWidth), height: dim(el.clientHeight) },
      ...(m?.layoutBox && { layoutBox: m.layoutBox }),
      dir,
      hinge: segments?.length ? hingeOf(segments, el.getBoundingClientRect()) : undefined,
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
  // Folding and unfolding changes viewport segments, sometimes without changing the element's size;
  // in environments with a no-op ResizeObserver stub (tests), the window resize listener also drives measure.
  // Once a real ResizeObserver fires and there is no viewport.segments API, drop the duplicate window listener
  // so every window resize measures once instead of twice.
  let offResize: (() => void) | null = onWindow(window, "resize", measure);
  const onObserved = () => {
    if (offResize && typeof ResizeObserver !== "undefined" && (segmentsOf()?.length ?? 0) <= 1) {
      offResize();
      offResize = null;
    }
    if (o.flush) o.flush(measure);
    else measure();
  };
  // A fold that turns from book to tabletop changes the segments alone: their media queries say so.
  const stops = [
    cancelHold,
    observeResize(el, onObserved),
    watchDirection(onDirection, el),
    () => offResize?.(),
    ...[
      (navigator as { devicePosture?: EventTarget }).devicePosture,
      ...["horizontal", "vertical"].map((a) =>
        globalThis.window?.matchMedia?.(`(${a}-viewport-segments: 2)`),
      ),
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
