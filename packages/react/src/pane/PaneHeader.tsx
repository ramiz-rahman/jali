import type { PaneNode } from "@jali/core";
import { startPaneDrag, type Chrome, type JaliStore } from "@jali/core/adapter";
import type { ReactNode, Ref, SyntheticEvent } from "react";
import { useJaliIcons } from "../icons/context";
import { ICON } from "../icons/sized";
import type { HeaderSlot } from "./header-slot";
import type { NarrowLevel } from "./header-width";
import { HeaderActions } from "./HeaderActions";
import type { PaneMenuAt } from "./PaneMenu";

interface Props {
  store: JaliStore;
  node: PaneNode;
  chrome: Chrome;
  /** Its title, or the tab strip of the group it is shown in. */
  children: ReactNode;
  title: string;
  zoomed: boolean;
  tabs: boolean;
  draggable: boolean;
  // React's own Ref: its 18 and 19 types differ on whether a RefObject's `current` may be null.
  headerRef: Ref<HTMLDivElement>;
  header: HeaderSlot;
  /** The content has its own controls (useHeaderActions). */
  tools: boolean;
  narrow: NarrowLevel;
  openMenu: (at: PaneMenuAt, from: HTMLElement | null) => void;
}

/** The event happened in the element's own DOM, not in something a control in it portalled elsewhere. */
const inHeader = (e: SyntheticEvent) => e.currentTarget.contains(e.target as Node);

/** How far a narrow header has given way, as its data-narrow says it. */
const narrowName = (narrow: NarrowLevel) =>
  narrow === 2 ? "tools" : narrow === 1 ? "actions" : undefined;

/** A grip only where the pane may be dragged (Jali's chrome, and the app's `allow`). */
function Grip({ on }: { on: boolean }) {
  const icon = useJaliIcons();
  if (!on) return null;
  return (
    <span className="jali-grip" aria-hidden>
      <icon.grip {...ICON.header} />
    </span>
  );
}

/** A pane's header: the grip, its title or tabs, the content's controls and Jali's buttons. */
export function PaneHeader(props: Props) {
  const { store, node, chrome, draggable, narrow, openMenu } = props;
  // A curated page's Single view: the header is visually hidden and offers nothing.
  const shown = chrome.header === "shown";
  const { actions } = store;
  return (
    <div
      ref={props.headerRef}
      className="jali-pane-header"
      data-narrow={narrowName(narrow)}
      // Right-click on the header (not a tab: its strip has its own) opens the pane's menu. The content below is
      // the app's, so its right-click stays the app's. Each handler takes only events from inside the header's
      // DOM: React also passes up events from what a header control portalled elsewhere (a menu, an app's
      // popover), and a press there must not drag the pane, nor a double-click maximise it.
      onContextMenu={(e) => {
        if (
          !chrome.menu ||
          props.tabs ||
          !inHeader(e) ||
          (e.target as HTMLElement).closest("input, textarea, [contenteditable]")
        )
          return;
        e.preventDefault();
        openMenu({ pane: node.id, x: e.clientX, y: e.clientY }, store.dom.pane(node.id));
      }}
      onPointerDown={draggable ? (e) => inHeader(e) && startPaneDrag(store, e, node.id) : undefined}
      onDoubleClick={(e) => {
        if (!chrome.zoomable || !inHeader(e)) return;
        if ((e.target as HTMLElement).closest("button")) return;
        actions.toggleZoom(node.id);
      }}
    >
      <Grip on={draggable} />
      {props.children}
      {props.tools && shown && narrow < 2 ? (
        <div className="jali-pane-tools" ref={props.header.target} />
      ) : null}
      {!shown ? null : (
        <HeaderActions
          id={node.id}
          title={props.title}
          zoomed={props.zoomed}
          chrome={chrome}
          tabs={props.tabs}
          narrow={narrow}
          onMenu={(at, from) => openMenu({ pane: node.id, ...at }, from)}
        />
      )}
    </div>
  );
}
