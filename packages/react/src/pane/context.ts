/** The pane a component is inside, for the hooks that act for it (usePane, useCommands, usePaneState, ...). */
import type { NodeId } from "@jali/core";
import { createContext, useContext } from "react";
import type { PaneHost } from "@jali/core/adapter";
import type { PaneProps } from "../define";
import type { HeaderSlot } from "./header-slot";

export interface PaneContextValue {
  /** The pane's node id; null in the peek sheet, which keeps nothing. */
  id: NodeId | null;
  host: PaneHost;
  props: PaneProps;
  /** Where useHeaderActions puts the content's controls; absent in the peek sheet, which has no header. */
  header?: HeaderSlot;
}

export const PaneContext = /* @__PURE__ */ createContext<PaneContextValue | null>(null);

export function usePaneContext(hook: string): PaneContextValue {
  const pane = useContext(PaneContext);
  if (!pane) throw new Error(`${hook}() must be called inside a pane's component`);
  return pane;
}
