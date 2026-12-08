/**
 * `docks()` & `dock()`: app-lifetime panes at the workspace's edges, outside the layout tree (#100).
 *
 *   import { docks, dock } from "jali-layout/docks";
 *   import "jali-layout/docks.css";
 */
import { coreDocks, dock, type DockDefinition, type Feature } from "@jali/core/adapter";
import type { ReactParts } from "../features/feature-parts";
import { DocksLayer } from "./DocksLayer";

export { dock };
export type {
  DockDefinition,
  DockEdge,
  DockEvent,
  DockOptions,
  DockPlace,
  DockSize,
  DockState,
  JaliDocks,
} from "@jali/core/adapter";

/** Edge, floating, and phone-sheet docks, for `createJali({ features })`. */
export function docks(list: readonly DockDefinition[]): Feature {
  return {
    ...coreDocks(list),
    parts: { docks: DocksLayer } satisfies Pick<ReactParts, "docks">,
  };
}
