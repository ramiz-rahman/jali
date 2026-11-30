import { useContext, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { PaneContext } from "./context";
import { hasHeaderContent, type HeaderSlotState } from "./header-slot";
import { useOrder } from "./hooks";

const noopSub = () => () => {};
const emptySlot: HeaderSlotState = { controls: null, el: null, owner: null };
const getEmpty = () => emptySlot;

/**
 * Put the pane's own controls in its header, portalled from where this component renders so React contexts created
 * inside the pane (such as a form, editor or selection provider) reach them. Jali places them in `.jali-pane-tools`,
 * after the title (and Following / Kept) and before Jali's buttons.
 *
 * One set of controls shows per pane, shared with `useHeaderActions` by render order: of those mounted together, the
 * innermost wins; after that, the latest mounted with controls. Unmounting or rendering nothing releases only this
 * component's claim, and the previous one shows again. A narrow header hides them once Jali's own buttons have moved
 * into the pane's menu (`data-narrow="tools"`), and the menu lists the pane's commands (`useCommands`) in their place,
 * so give each control a command as well. The peek sheet has no header, so nothing renders there.
 */
export function PaneHeaderActions({ children }: { children?: ReactNode }): ReactNode {
  const pane = useContext(PaneContext);
  if (!pane) throw new Error("<PaneHeaderActions> must be rendered inside a pane's component");
  const { header } = pane;
  const seq = useOrder();
  const active = hasHeaderContent(children);
  // Before paint, so the header never shows a frame without the controls.
  useIsomorphicLayoutEffect(() => {
    if (!header || !active) return;
    header.claim(seq);
    return () => header.release(seq);
  }, [header, seq, active]);
  const { owner, el } = useSyncExternalStore(
    header ? header.subscribe : noopSub,
    header ? header.get : getEmpty,
    getEmpty,
  );
  return active && owner === seq && el ? createPortal(children, el) : null;
}
