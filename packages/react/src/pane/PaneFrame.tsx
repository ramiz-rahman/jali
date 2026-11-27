import { own } from "@jali/core/adapter";
import type { NodeId, PaneNode } from "@jali/core";
import { memo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { PaneOutlet, usePaneParts } from "./content";
import { TabMenu, type TabMenuAt } from "./TabMenu";
import {
  ALONE_CHROME,
  can,
  paneDomId,
  roleOf,
  shownTitle,
  titleOf,
  sameFrame,
  type Frame,
  type JaliStore,
} from "@jali/core/adapter";
import { usePaneAttributesOf, useStore, useUi, type ReactJaliStore } from "../state/react";
import { DropZoneLabel } from "../workspace/DropIndicator";
import { FollowControl, NotInResults } from "./FollowControl";
import type { Chrome } from "@jali/core/adapter";
import { PaneHeader } from "./PaneHeader";
import { PaneTitle } from "./PaneTitle";
import { TabStrip } from "./TabStrip";
import { useUnsavedOf } from "./Unsaved";
import { renameFieldOf, useCanRename } from "./rename";
import { useInert } from "./inert";
import { useHasHeaderControls } from "./header-slot";
import { useNarrowHeader } from "./header-width";
import { useWorkspaceLabel } from "../a11y/landmark";
import { panelId, tabId, titleId } from "../ids";

interface Props {
  frame: Frame;
  chrome: Chrome;
  dropTarget: boolean;
}

/** A data-* flag: present when on, absent (not "false") when off. */
const flag = (on: boolean | undefined) => on || undefined;

/** Shift+F10 or the menu key. */
const isMenuKey = (e: KeyboardEvent) => e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey);

/** The keyboard opens the pane's menu on the pane or its header (a tab opens its own), never from a field. */
function fromPaneOrHeader(e: KeyboardEvent<HTMLElement>, header: HTMLElement | null) {
  const target = e.target as HTMLElement;
  if (target !== e.currentTarget && !header?.contains(target)) return false;
  return !target.closest("input, textarea, [contenteditable]");
}

/** Where the pane's menu opens from the keyboard: under its ⋯ button (or the header), or null when it doesn't. */
function keyMenuAt(e: KeyboardEvent<HTMLElement>, store: JaliStore) {
  if (e.defaultPrevented || !isMenuKey(e)) return null;
  const header = e.currentTarget.querySelector<HTMLElement>(".jali-pane-header");
  if (!fromPaneOrHeader(e, header)) return null;
  e.preventDefault();
  const r = (
    e.currentTarget.querySelector<HTMLElement>(".jali-act-menu") ?? header
  )?.getBoundingClientRect();
  if (!r) return null;
  const rtl = store.get().dir === "rtl";
  return { x: rtl ? r.left : r.right, y: r.bottom + 2, end: true };
}

/** The pane's menu: where it is open, and focus back to what opened it when it closes. */
function usePaneMenu(store: JaliStore, id: NodeId) {
  const [menu, setMenu] = useState<TabMenuAt | null>(null);
  // What opened the menu (the ⋯ button, the pane for a right-click or Shift+F10): focus goes back there when it
  // closes. Taken from the event, not from what has focus: Safari doesn't focus a button it is clicked.
  const opener = useRef<HTMLElement | null>(null);
  const open = (at: TabMenuAt, from: HTMLElement | null) => {
    opener.current = from;
    setMenu(at);
  };
  const close = (refocus: boolean) => {
    setMenu(null);
    const back = opener.current;
    opener.current = null;
    if (refocus)
      (back?.isConnected && back !== document.body ? back : store.dom.pane(id))?.focus({
        preventScroll: true,
      });
  };
  return { menu, open, close };
}

/** The role the pane fills in a curated page, if it fills one. */
function paneRole(store: ReactJaliStore, page: boolean, node: PaneNode) {
  const profile = store.env.profile;
  return page && node.role && profile ? roleOf(profile, node.role) : undefined;
}

/** Where the pane sits: its rect in the workspace, or the whole window in full screen. */
function paneStyle({ rect, hidden }: Frame, full: boolean): CSSProperties {
  if (full) return { position: "fixed", inset: 0 };
  return {
    left: rect.x,
    top: rect.y,
    width: rect.width,
    height: rect.height,
    display: hidden ? "none" : undefined,
  };
}

function paneClass(
  { focused, zoomed }: Frame,
  chrome: Chrome,
  s: { alone: boolean; full: boolean; isDragged: boolean; dropTarget: boolean },
) {
  return [
    "jali-pane",
    !chrome.island && "is-bare",
    s.alone && "is-alone",
    s.full && "is-bare",
    focused && "is-focused",
    zoomed && "is-zoomed",
    s.isDragged && "is-dragged",
    s.dropTarget && "is-drop-target",
  ]
    .filter(Boolean)
    .join(" ");
}

/** What the pane says of itself: its activity, unsaved work and whether its title is being renamed. */
function usePaneMarks(node: PaneNode, inGroup: boolean) {
  const activity = useUi((s) => own(s.activity, node.id));
  const dirty = useUnsavedOf(node.id);
  const renaming = useUi((s) => s.renaming?.pane === node.id) && !inGroup;
  return { activity, dirty, renaming };
}

/** The pane's parts, wherever its content renders (content.tsx); the content's own controls (useHeaderActions), and
 *  how far a narrow header has given way to keep its title. */
function useHeaderFit(id: NodeId) {
  const parts = usePaneParts(id);
  const tools = useHasHeaderControls(parts.header);
  const headerRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrowHeader(headerRef, tools ? 2 : 1);
  return { parts, tools, headerRef, narrow };
}

/** The pane in a curated page: whether there is one, whether the header is bare, and how opened panes are told apart. */
function usePagePlace(store: ReactJaliStore, node: PaneNode) {
  const page = useUi((s) => !!s.page);
  // A curated page in Single: the page tabs name the one view and choose it, so the pane header is visually hidden
  // and offers nothing (no grip, tuck, maximise or close) that a keyboard user could land on unseen.
  const bare = useUi((s) => s.page?.mode === "single");
  const bareRef = useInert(bare);
  const boundary = useUi((s) => s.settings.boundary);
  const role = paneRole(store, page, node);
  // In a curated page, a pane without a role was opened by following a link: it belongs to the investigation.
  const opened = page && !node.role;
  return {
    bare,
    bareRef,
    role,
    origin: opened ? "opened" : role ? "role" : undefined,
    boundary: opened ? boundary : undefined,
    badge: opened && boundary === "tint" ? store.messages.pane.opened : undefined,
  };
}

/** A grip only where the pane may be dragged (Jali's chrome, and the app's `allow`). */
const canDrag = (store: JaliStore, chrome: Chrome, bare: boolean, id: NodeId) =>
  chrome.draggable && !bare && can(store, "startDrag", id).ok;

/** Its own live title only: another pane's new title doesn't re-render this frame. */
function useLiveTitles(id: NodeId) {
  const live = useUi((s) => own(s.titles, id));
  return live === undefined ? undefined : { [id]: live };
}

/** Full screen: the pane covers the window (and the browser, asked by the instance, takes the whole screen). */
const useFullScreen = (id: NodeId, hidden: boolean) => useUi((s) => s.fullScreen === id) && !hidden;

/** Its tab's panel, when it shows for a tab strip (APG tabs): the region stays on the section. */
const panelOf = (dom: string, id: NodeId, tab: boolean) => ({
  id: panelId(dom, id),
  ...(tab ? { role: "tabpanel", "aria-labelledby": tabId(dom, id) } : {}),
});

/** The pane's menu, while it is open. */
function PaneMenu({ menu, commands }: { menu: ReturnType<typeof usePaneMenu>; commands: boolean }) {
  if (!menu.menu) return null;
  return <TabMenu at={menu.menu} commands={commands} onClose={menu.close} />;
}

/** Named by its title; in an instance the host named, by its title and the instance's name. */
const regionName = (store: JaliStore, title: string, label: string | undefined, id: NodeId) =>
  label
    ? { "aria-label": store.messages.panes.within(title, label) }
    : { "aria-labelledby": titleId(store.dom.id, id) };

/** A tab strip in the header, for a pane shown as one of a group's tabs. */
function GroupLead(props: {
  group: NonNullable<Frame["group"]>;
  node: PaneNode;
  bare: boolean;
  bareRef: (el: HTMLElement | null) => void;
}) {
  return (
    <>
      <div className="jali-bare-inert" ref={props.bareRef}>
        <TabStrip group={props.group} owner={props.node.id} />
      </div>
      {/* The shown tab's: a tab that follows a list says so, and can be kept, as a pane on its own can. */}
      {props.bare ? null : <FollowControl node={props.node} compact />}
    </>
  );
}

export const PaneFrame = /* @__PURE__ */ memo(
  function PaneFrame({ frame, chrome, dropTarget }: Props) {
    const { node, hidden, focused, zoomed, covered, group } = frame;
    const alone = chrome === ALONE_CHROME;
    const store = useStore();
    const menu = usePaneMenu(store, node.id);
    const RenameField = renameFieldOf(store);
    const { actions } = store;
    const { activity, dirty, renaming } = usePaneMarks(node, !!group);
    const canRename = useCanRename();
    const coveredRef = useInert(covered);
    const isDragged = useUi((s) => s.dnd?.dragged === node.id);
    const { parts, tools, headerRef, narrow } = useHeaderFit(node.id);
    const { bare, bareRef, role, origin, boundary, badge } = usePagePlace(store, node);
    const draggable = canDrag(store, chrome, bare, node.id);
    const named = useWorkspaceLabel();
    const titles = useLiveTitles(node.id);
    const marks = usePaneAttributesOf(node.id);
    const title = titleOf(store.env, node, titles);
    const full = useFullScreen(node.id, hidden);
    const dom = store.dom.id;

    return (
      <section
        {...marks}
        id={paneDomId(dom, node.id)}
        role="region"
        {...regionName(store, title, named.label, node.id)}
        tabIndex={-1}
        data-pane={node.id}
        data-kind={node.ref.kind}
        data-focused={flag(focused)}
        data-alone={flag(alone)}
        data-full-screen={flag(full)}
        data-framed={flag(chrome.island && !full)}
        data-zoomed={flag(zoomed)}
        data-dragged={flag(isDragged)}
        data-drop-target={flag(dropTarget)}
        data-unsaved={flag(dirty)}
        data-origin={origin}
        data-boundary={boundary}
        data-covered={flag(covered)}
        aria-hidden={flag(covered)}
        ref={coveredRef}
        onPointerDownCapture={() => actions.focusPane(node.id)}
        onFocusCapture={() => store.get().view.focused !== node.id && actions.focusPane(node.id)}
        // The pane's menu from the keyboard (Shift+F10 or the menu key), on the pane or its header: a tab opens its
        // own, and the content's keys are the app's.
        onKeyDown={(e) => {
          const at = bare ? null : keyMenuAt(e, store);
          if (at) menu.open({ pane: node.id, ...at }, e.currentTarget);
        }}
        className={paneClass(frame, chrome, { alone, full, isDragged, dropTarget })}
        style={paneStyle(frame, full)}
      >
        <PaneHeader
          store={store}
          node={node}
          chrome={chrome}
          title={title}
          zoomed={zoomed}
          tabs={!!group}
          bare={bare}
          draggable={draggable}
          headerRef={headerRef}
          header={parts.header}
          tools={tools}
          narrow={narrow}
          openMenu={menu.open}
        >
          {group ? (
            <GroupLead group={group} node={node} bare={bare} bareRef={bareRef} />
          ) : (
            <PaneTitle
              node={node}
              role={role}
              id={titleId(dom, node.id)}
              title={title}
              shows={shownTitle(store.env, node, titles)}
              field={RenameField}
              renaming={renaming}
              dirty={dirty}
              activity={activity}
              bare={bare}
              badge={badge}
              rename={() => {
                if (bare || !canRename(node.id)) return false;
                actions.startRename(node.id);
                return true;
              }}
            />
          )}
        </PaneHeader>
        <PaneMenu menu={menu} commands={narrow === 2} />
        {dropTarget ? <DropZoneLabel paneId={node.id} /> : null}
        <NotInResults node={node} />
        <PaneOutlet frame={frame} parts={parts} panel={panelOf(dom, node.id, !!group)} />
      </section>
    );
  },
  (a, b) => a.chrome === b.chrome && a.dropTarget === b.dropTarget && sameFrame(a.frame, b.frame),
);
