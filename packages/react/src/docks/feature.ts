/**
 * `docks()` & `dock()`: app-lifetime panes at the workspace's edges, outside the layout tree (#100).
 *
 *   import { docks, dock } from "jali-layout/docks";
 *   import "jali-layout/docks.css";
 */
import {
  coreDocks,
  dock,
  type DockDefinition,
  type DockState,
  type Feature,
  type NodeId,
} from "@jali/core/adapter";
import type { ReactParts } from "../features/feature-parts";
import { useStore } from "../state/context";
import { shallow, useSelected } from "../state/select";
import { DockFrame } from "./DocksLayer";

export { dock };
export type {
  DockDefinition,
  DockEdge,
  DockEvent,
  DockOptions,
  DockBounds,
  DockPlace,
  DockSize,
  DockState,
  JaliDocks,
} from "@jali/core/adapter";

/** The same dock: its size is a new object each time it is read. */
const sameDock = (a?: DockState, b?: DockState) =>
  shallow({ ...a, size: 0 }, { ...b, size: 0 }) && shallow(a?.size, b?.size);

/**
 * Dock `id` as it is now (`jali.docks.get(id)`), re-rendering when it opens, closes, moves or changes size: for a
 * button of your own, inside `<JaliRoot>`. `undefined` when the instance has no such dock.
 */
export function useDock(id: NodeId | undefined): DockState | undefined {
  const { subscribe, jali } = useStore();
  return useSelected(subscribe, jali.get, () => jali.docks.get(id!), sameDock);
}

/** Edge, floating, and phone-sheet docks, for `createJali({ features })`. */
export function docks(list: readonly DockDefinition[]): Feature {
  return {
    ...coreDocks(list),
    parts: { docks: DockFrame } satisfies Pick<ReactParts, "docks">,
  };
}
