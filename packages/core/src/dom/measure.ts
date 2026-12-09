/**
 * The instance's element in the page, measured into the store (`store.measure`): its usable size (minus the inset),
 * its reading direction and a fold across it; and whether the on-screen keyboard is up. An adapter calls these once
 * its element is attached, and calls the stop they return when it goes.
 */
import type { JaliStore } from "../state/store";
import { hingeOf } from "../present/stack";
import { directionOf, watchDirection } from "./direction";
import { observeResize } from "./resize";
import { devMessage } from "../dev-message";

// Development checks test the literal, so a production build drops them and their messages (dev.ts).
declare const process: { env: { NODE_ENV?: string } };

/** What `watchMeasure` can be told: `held`, an instance that hydrates a server's HTML, whose measuring waits for
 *  `whenReady` (its panes' boundaries hydrated), then measures at once. */
export interface MeasureOptions {
  held?: { whenReady(then: () => void): () => void };
}

/**
 * The instance's usable size follows the element, and so does its reading direction (an ancestor's `dir`, read again
 * when any `dir` on the page changes), unless the instance was given one, and a fold across it, from the browser's
 * viewport segments (Chrome and Edge 138 and later; none elsewhere). Returns the stop.
 */
export function watchMeasure(store: JaliStore, el: HTMLElement, o: MeasureOptions = {}) {
  const { inset } = store.env.spacing;
  let held = !!o.held;
  const padOf = () => {
    const p = store.env.docks ? store.model().docks?.paneInset : undefined;
    return p ? { x: p.left + p.right, y: p.top + p.bottom } : { x: inset * 2, y: inset * 2 };
  };
  const measure = () => {
    if (held) return;
    const pad = padOf();
    const width = Math.max(0, Math.floor(el.clientWidth - pad.x)),
      height = Math.max(0, Math.floor(el.clientHeight - pad.y));
    const segments = (window as { viewport?: { segments?: DOMRect[] | null } }).viewport?.segments;
    store.measure({
      area: { width, height },
      dir: directionOf(store.env.dir, el),
      hinge: hingeOf(segments ?? undefined, el.getBoundingClientRect()),
    });
  };
  const cancelHold = o.held?.whenReady(() => {
    held = false;
    measure();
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
  const unobserve = observeResize(el, measure);
  const unwatch = watchDirection(measure);
  // Folding and unfolding changes the segments, sometimes without changing the element's size.
  window.addEventListener("resize", measure);
  const posture = (navigator as { devicePosture?: EventTarget }).devicePosture;
  posture?.addEventListener("change", measure);
  // A fold that turns from book to tabletop changes the segments alone: their media queries say so.
  const folds = ["(horizontal-viewport-segments: 2)", "(vertical-viewport-segments: 2)"].map((q) =>
    window.matchMedia?.(q),
  );
  folds.forEach((q) => q?.addEventListener?.("change", measure));
  return () => {
    cancelHold?.();
    unobserve();
    unwatch();
    window.removeEventListener("resize", measure);
    posture?.removeEventListener("change", measure);
    folds.forEach((q) => q?.removeEventListener?.("change", measure));
  };
}

/** Tells the store whether the on-screen keyboard (or anything else) takes a quarter or more of the window's height,
 *  as it changes. Returns the stop. */
export function watchKeyboard(store: JaliStore): () => void {
  const vv = typeof window === "undefined" ? undefined : window.visualViewport;
  if (!vv) return () => {};
  const check = () => {
    const keyboardUp = vv.height < window.innerHeight * 0.75;
    if (!!store.get().keyboardUp !== keyboardUp) store.set({ keyboardUp });
  };
  check();
  vv.addEventListener("resize", check);
  return () => vv.removeEventListener("resize", check);
}
