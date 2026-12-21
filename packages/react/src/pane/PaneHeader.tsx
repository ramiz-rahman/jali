import { startPaneDrag } from "@jali/core/adapter";
import { useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { useJaliIcons } from "../icons/context";
import { ICON } from "../icons/sized";
import { useStore } from "../state/context";
import { useFrame } from "./frame-context";
import { useNarrowHeader, type NarrowLevel } from "./header-width";
import { HeaderActions } from "./HeaderActions";

/** The event happened in the element's own DOM, not in something a control in it portalled elsewhere. */
const inHeader = (e: SyntheticEvent) => e.currentTarget.contains(e.target as Node);

/** A right-click there is the app's: in a field, or in a control the content portalled elsewhere. */
const appsOwn = (e: SyntheticEvent) =>
  !inHeader(e) || !!(e.target as HTMLElement).closest("input, textarea, [contenteditable]");

/** How far a narrow header has given way, as its data-narrow says it. */
const narrowName = (narrow: NarrowLevel) =>
  narrow === 2 ? "tools" : narrow === 1 ? "actions" : undefined;

/** A pane's header: the grip, its title or tabs (`children`), the content's controls and Jali's buttons. */
export function PaneHeader({ children }: { children: ReactNode }) {
  const store = useStore();
  const icon = useJaliIcons();
  const { node, frame, face, chrome, narrowRef, slot, tools, draggable, openMenu } = useFrame();
  const tabs = !!frame.group;
  const headerRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrowHeader(
    headerRef,
    tools ? 2 : 1,
    tabs,
    frame.group ? frame.group.active : face.title,
  );
  narrowRef.current = narrow;
  // Mount the hover-only grip SVG lazily so idle panes in large grids avoid extra SVG DOM nodes.
  const [gripShown, setGripShown] = useState(false);
  // A curated page's Single view: the header is visually hidden and offers nothing.
  const shown = chrome.header === "shown";
  return (
    <div
      ref={headerRef}
      className="jali-pane-header"
      data-narrow={narrowName(narrow)}
      onPointerEnter={draggable && !gripShown ? () => setGripShown(true) : undefined}
      // Right-click on the header (not a tab: its strip has its own) opens the pane's menu. The content below is
      // the app's, so its right-click stays the app's. Each handler takes only events from inside the header's
      // DOM: React also passes up events from what a header control portalled elsewhere (a menu, an app's
      // popover), and a press there must not drag the pane, nor a double-click maximise it.
      onContextMenu={(e) => {
        if (!chrome.menu || tabs || appsOwn(e)) return;
        e.preventDefault();
        openMenu({ pane: node.id, x: e.clientX, y: e.clientY }, store.dom.pane(node.id));
      }}
      onPointerDown={draggable ? (e) => inHeader(e) && startPaneDrag(store, e, node.id) : undefined}
      onDoubleClick={(e) => {
        if (!chrome.zoomable || !inHeader(e)) return;
        if (
          (e.target as HTMLElement).closest(
            "button, [role='tab'], input, textarea, select, [contenteditable]",
          )
        )
          return;
        store.actions.toggleZoom(node.id);
      }}
    >
      {/* A grip only where the pane may be dragged (Jali's chrome, and the app's `allow`). */}
      {draggable ? (
        <span className="jali-grip" aria-hidden>
          {gripShown ? <icon.grip {...ICON.header} /> : null}
        </span>
      ) : null}
      {children}
      {tools && shown && narrow < 2 ? <div className="jali-pane-tools" ref={slot.target} /> : null}
      {/* A hidden tab keeps its content and app controls. Only a displayed header needs Jali's buttons. */}
      {shown && (!frame.hidden || frame.covered) ? <HeaderActions narrow={narrow} /> : null}
    </div>
  );
}
