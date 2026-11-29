/**
 * What a pane's frame knows, for the parts of its header (the header, its title or tab strip, its buttons): one value
 * instead of a dozen props drilled through two layers. The frame keeps the subscriptions (its face, how far its header
 * has given way, its grip), so what renders again is what rendered before (tests/render-counts.test.tsx).
 */
import type { PaneNode } from "@jali/core";
import type { Chrome, Frame } from "@jali/core/adapter";
import { createContext, useContext, type Ref } from "react";
import type { PaneFace } from "./face";
import type { HeaderSlot } from "./header-slot";
import type { NarrowLevel } from "./header-width";
import type { PaneMenuAt } from "./PaneMenu";

export interface FrameValue {
  node: PaneNode;
  frame: Frame;
  chrome: Chrome;
  face: PaneFace;
  /** The header element, which the frame measures to see how far it has given way (`narrow`). React's own Ref: its
   *  18 and 19 types differ on whether a RefObject's `current` may be null. */
  headerRef: Ref<HTMLDivElement>;
  /** How far a narrow header has given way (header-width.ts). */
  narrow: NarrowLevel;
  /** The slot the content's own controls go in (useHeaderActions), and whether it has given some. */
  slot: HeaderSlot;
  tools: boolean;
  /** The header drags the pane: Jali's chrome and the app's `allow`. */
  draggable: boolean;
  /** Opens the pane's menu at a point, giving focus back to `from` as it closes. */
  openMenu(at: PaneMenuAt, from: HTMLElement | null): void;
}

export const FrameContext = /* @__PURE__ */ createContext<FrameValue | null>(null);

/** The frame a header part is in. */
export function useFrame(): FrameValue {
  const frame = useContext(FrameContext);
  if (!frame) throw new Error("a pane header's part outside its frame");
  return frame;
}
