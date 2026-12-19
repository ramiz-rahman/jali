/**
 * Where everything in the layout goes, from one calculation over core's `frames`: which presentation shows, the box
 * the frames sit in, each frame's final rect (a pane alone full-bleed included), and stacked view's divider. The adapter
 * measures the area, and tells the store whether the keyboard is up and where the person left the divider; it draws
 * what this returns, and the public model (`jali.model()`) reads the same, so it says what is drawn. Pure.
 */
import type { ViewState } from "../layout/types";
import type { ModelGeometry } from "../state/model";
import type { Presentation } from "./chrome";
import { SWITCHER_H } from "../tokens";
import type { EdgeInsets } from "../docks/types";
import { defaultStackShare, frames, stackSplit, type Frame } from "./frames";

/** A box in the layout's coordinates. */
export interface LayoutBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PlacementInput {
  /** The measured area: the instance's size inside its inset. */
  area: { width: number; height: number };
  /** A curated page is showing (its tabs choose the view, so there is no pane switcher and no stacking). */
  page?: boolean;
  /** The on-screen keyboard is up: stacked view shows one pane, unless across a fold. */
  keyboardUp?: boolean;
  /** Stacked view: the top pane's share once the person moved the divider. Left out, the kinds' heights decide. */
  share?: number | undefined;
}

export interface Placement {
  presentation: Presentation;
  /** Tiled, with one pane on screen and nothing zoomed: drawn full-bleed and quiet. */
  alone: boolean;
  /** Stacked view: two linked panes, one above the other or either side of a fold. */
  stacked: boolean;
  /** Where the frames are measured from (under the pane switcher in single view, inside the inset when tiled). */
  inner: LayoutBox;
  /** The element the frames are drawn in: `inner`, or the whole instance when a pane is alone. */
  bleed: LayoutBox;
  /** Every pane's frame, with its final rect in `bleed`'s coordinates. */
  frames: Frame[];
  /** Stacked view without a fold: the divider, in the room between the panes, and the top pane's share it shows. */
  divider?: { share: number; y: number; height: number };
}

export const pageInsets = (m: ModelGeometry, page: boolean) =>
  page ? m.docks?.paneInset : undefined;

export function screenSize(area: PlacementInput["area"], inset: number, edges?: EdgeInsets) {
  return {
    width: area.width + (edges ? edges.left + edges.right : inset * 2),
    height: area.height + (edges ? edges.top + edges.bottom : inset * 2),
  };
}

function innerBox(m: ModelGeometry, area: PlacementInput["area"], page: boolean): LayoutBox {
  const { inset } = m.env.spacing;
  const edges = pageInsets(m, page);
  if (m.onePane) {
    // On a phone, page tabs replace the pane switcher.
    const top = page ? 0 : SWITCHER_H;
    const { width, height } = screenSize(area, inset, edges);
    return { left: 0, top, width, height: Math.max(0, height - top) };
  }
  const mid = page ? undefined : m.docks?.middle;
  if (mid) return { left: inset + mid.x, top: inset + mid.y, width: mid.width, height: mid.height };
  return {
    left: edges ? edges.left : inset,
    top: edges ? edges.top : inset,
    width: area.width,
    height: area.height,
  };
}

export function placement(m: ModelGeometry, view: ViewState, input: PlacementInput): Placement {
  const { area, page = false, keyboardUp = false } = input;
  const single = m.onePane;
  const presentation: Presentation = single ? "onePane" : "tiled";
  const { inset, gap } = m.env.spacing;
  const inner = innerBox(m, area, page);
  // One pane on screen, tiled: full-bleed and quiet, as a plain tab strip would be. Not a maximised pane: the others
  // are behind it, and it needs its Restore. Not while an edge dock is open beside it.
  const alone =
    !single &&
    !page &&
    !view.zoomed &&
    !m.docks?.slots.length &&
    !m.layout.overlay?.floats?.length &&
    m.visible.length === 1;
  const bleed = alone ? { left: 0, top: 0, ...screenSize(area, inset) } : inner;
  // Across a fold the two halves stay whatever the keyboard does: they are two screens.
  const stacked = single && !page && !!m.stacked && (!keyboardUp || !!m.stacked.hinge);
  // The top pane's share, worked out once: the frames are split by it and the divider shows it.
  const share = stacked ? (input.share ?? defaultStackShare(m, inner.height)) : undefined;
  const placed = frames(
    m,
    view,
    presentation,
    { width: inner.width, height: inner.height },
    stacked ? share : false,
    { x: inner.left, y: inner.top },
  );
  const whole = { x: 0, y: 0, width: bleed.width, height: bleed.height };
  return {
    presentation,
    alone,
    stacked,
    inner,
    bleed,
    // A row that scrolls places its own frames along its content.
    frames: alone ? placed.map((f) => (f.hidden || f.strip ? f : { ...f, rect: whole })) : placed,
    ...(share !== undefined && !m.stacked?.hinge
      ? { divider: { share, ...stackSplit(inner.height, share, gap) } }
      : {}),
  };
}
