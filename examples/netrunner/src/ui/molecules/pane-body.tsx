/**
 * A pane's scrolling body, the one element every pane kind puts its content in. What is drawn inside it reaches it
 * through `usePaneBody` (to keep a row in view, to follow a replay), not by looking for a class name in the page.
 */
import { createContext, useContext, useRef, type HTMLAttributes, type RefObject } from "react";

const Body = createContext<RefObject<HTMLDivElement | null> | null>(null);

/** `className` names the pane ("pane-body packets"); the rest goes on the element. */
export function PaneBody({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div {...rest} ref={ref} className={className ? `pane-body ${className}` : "pane-body"}>
      <Body value={ref}>{children}</Body>
    </div>
  );
}

/** The pane body this is drawn in, the element that scrolls: read `.current` in an effect or a handler. */
export const usePaneBody = (): RefObject<HTMLDivElement | null> | null => useContext(Body);
