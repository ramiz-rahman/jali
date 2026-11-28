/** What the timeline draws its canvas with: the theme's colours, and a backing store at the screen's pixel ratio. */

/**
 * Reads a CSS custom property as a colour a canvas can use, resolved on `el` (so the theme and skin apply). Canvas
 * can't read `var()`, so a canvas visual reads its palette through this, again whenever the theme changes.
 */
export function cssColor(el: Element, name: string, fallback = "#888"): string {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}

/**
 * Sizes a canvas to its box at the device's pixel ratio and returns the 2D context scaled to CSS pixels, with the
 * box's width and height. Call it at the top of each draw: it only resizes the backing store when the box changed.
 */
export function fitCanvas(
  canvas: HTMLCanvasElement,
): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}
