/**
 * How the top bar's slab gives way: by the room it has, measured, never by guessed window widths. Each step takes
 * something out or tightens something, in a fixed order (`STEPS`); on every resize, and once the fonts have loaded,
 * the slab starts from nothing taken away and takes steps until its content fits. So two parts can never overlap or
 * overflow, at any width, zoom or font. A step taken is `data-fit-<name>` on the slab, kept while later ones are
 * taken too, and shell.css says what each does.
 */
import { useLayoutEffect, useRef } from "react";

/** The steps, in the order they are taken. */
const STEPS = [
  // The scrub dial's "10 s/turn" note, and narrower dial caps.
  "scrub-note",
  // Tighter gaps and padding, slightly narrower keys.
  "tight",
  // A narrower display, and no Reset key (it is in ⌘K too).
  "display",
  // No speed dial.
  "speed",
  // No studio name.
  "name",
  // The four layout keys fold into one menu key.
  "layout-menu",
  // No scrub dial.
  "scrub",
  // No loop and link keys.
  "loop",
  // No stop key; slightly shorter keys.
  "stop",
  // Two tiers (a phone).
  "two-tiers",
  // No stop key again, in two tiers.
  "stop-in-tiers",
] as const;

/** The ref for the slab. */
export function useFit() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = (level: number) => {
      STEPS.forEach((step, i) => el.toggleAttribute(`data-fit-${step}`, i < level));
    };
    const fits = () => el.scrollWidth <= el.clientWidth + 0.5;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      let level = 0;
      set(0);
      while (level < STEPS.length && !fits()) set(++level);
      el.dataset.fit = String(level);
    };
    measure();
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            frame = requestAnimationFrame(measure);
          })
        : null;
    ro?.observe(el);
    void document.fonts?.ready.then(measure);
    return () => {
      ro?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}
