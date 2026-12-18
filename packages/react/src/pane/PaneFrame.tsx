import {
  paneDomId,
  viewOf,
  sameFrame,
  type Frame,
  type JaliStore,
  type Chrome,
} from "@jali/core/adapter";
import type { NodeId, PaneNode } from "@jali/core";
import { memo, useMemo, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { focusOnEnter, PaneOutlet, usePaneParts } from "./content";
import { PaneMenu, type PaneMenuAt } from "./PaneMenu";
import { useCan, useUi } from "../state/select";
import { useStore, type ReactJaliStore } from "../state/context";
import { DropZoneLabel } from "../workspace/DropIndicator";
import { FollowControl, NotInResults } from "./FollowControl";
import { partOf } from "../features/feature-parts";
import { PaneHeader } from "./PaneHeader";
import { PaneTitle } from "./PaneTitle";
import { TabStrip } from "../tabs/TabStrip";
import { usePaneFace } from "./face";
import { FrameContext, useFrame } from "./frame-context";
import { useInert } from "./inert";
import { useHasHeaderControls } from "./header-slot";
import { useNarrowHeader } from "./header-width";
import { useWorkspaceLabel } from "../a11y/landmark";
import { isMenuKey, menuAt, useMenu } from "../a11y/Menu";
import { panelId, tabId, titleId } from "../dom/ids";
import { flag } from "../dom/attrs";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { play } from "../workspace/motion";

interface Props {
  frame: Frame;
  chrome: Chrome;
  dropTarget: boolean;
}

/** The keyboard opens the pane's menu on the pane or its header (a tab opens its own), never from a field. */
function fromPaneOrHeader(e: KeyboardEvent<HTMLElement>, header: HTMLElement | null) {
  const target = e.target as HTMLElement;
  if (target !== e.currentTarget && !header?.contains(target)) return false;
  return !target.closest("input, textarea, [contenteditable]");
}

/** Where the pane's menu opens from the keyboard: under its ⋯ button (or the header), or null when it doesn't. */
function keyMenuAt(e: KeyboardEvent<HTMLElement>, store: JaliStore, menu: boolean) {
  if (!menu || e.defaultPrevented || !isMenuKey(e)) return null;
  const header = e.currentTarget.querySelector<HTMLElement>(".jali-pane-header");
  if (!fromPaneOrHeader(e, header)) return null;
  e.preventDefault();
  const under = e.currentTarget.querySelector<HTMLElement>(".jali-act-menu") ?? header;
  return under ? menuAt(under, store.get().dir, { end: true }) : null;
}

/** The view the pane is in a curated page, if it is one. */
function paneView(store: ReactJaliStore, page: boolean, node: PaneNode) {
  const definition = store.env.page;
  return page && node.role && definition ? viewOf(definition, node.role) : undefined;
}

/** A grip only where the pane may be dragged: Jali's chrome (never a page's Single view), and the app's `allow`. */
const useGrip = (id: NodeId, chrome: Chrome) => useCan("startDrag", id).ok && chrome.draggable;

/** Where the pane sits: its rect in the workspace, or the whole window in full screen. */
function paneStyle({ rect, hidden, covered }: Frame, full: boolean): CSSProperties {
  if (full) return { position: "fixed", inset: 0 };
  return {
    left: rect.x,
    top: rect.y,
    width: rect.width,
    height: rect.height,
    display: hidden && !covered ? "none" : undefined,
  };
}

/**
 * Maximised from a tile it was showing, the pane grows out of it: the tile, as a clip of the maximised box (at 0, 0),
 * opens to the whole. Only the clip moves, so the content is laid out once, at full size, and no frame lays it out
 * again. The panes it covers stay in sight under it until it has grown; restoring is at once. Not from a row that
 * scrolls, whose rect is along its content rather than where it shows.
 */
function useGrow(frame: Frame) {
  const el = useRef<HTMLElement>(null);
  const last = useRef(frame);
  useIsomorphicLayoutEffect(() => {
    // The section is always there (hidden is display: none), and on mount `was` is `frame`, which plays nothing.
    const was = last.current;
    const { x, y, width, height } = was.rect;
    const { rect, covered } = frame;
    last.current = frame;
    const pane = el.current!;
    pane.inert = covered;
    if (was.covered || was.hidden || was.zoomed) return;
    if (frame.zoomed && was.strip === undefined)
      return play(pane, {
        clipPath: [
          `inset(${y}px ${rect.width - x - width}px ${rect.height - y - height}px ${x}px)`,
          "inset(-3rem)",
        ],
      });
    if (covered) return play(pane, { visibility: ["visible", "visible"] });
  }, [frame]);
  return el;
}

function paneClass(
  { focused, zoomed }: Frame,
  chrome: Chrome,
  full: boolean,
  isDragged: boolean,
  dropTarget: boolean,
) {
  return [
    "jali-pane",
    (!chrome.island || full) && "is-bare",
    chrome.alone && "is-alone",
    focused && "is-focused",
    zoomed && "is-zoomed",
    isDragged && "is-dragged",
    dropTarget && "is-drop-target",
  ]
    .filter(Boolean)
    .join(" ");
}

/** The pane in a curated page: whether there is one, and how opened panes are told apart. */
function usePagePlace(store: ReactJaliStore, node: PaneNode) {
  const page = useUi((s) => !!s.page);
  const boundary = useUi((s) => s.settings.boundary);
  const role = paneView(store, page, node);
  // In a curated page, a pane that isn't one of its views was opened by following a link.
  const opened = page && !node.role;
  return {
    role,
    origin: opened ? "opened" : role ? "role" : undefined,
    boundary: opened ? boundary : undefined,
    badge: opened && boundary === "tint" ? store.messages.pane.opened : undefined,
  };
}

/** Full screen: the pane covers the window (and the browser, asked by the instance, takes the whole screen). */
const useFullScreen = (id: NodeId, hidden: boolean) => useUi((s) => s.fullScreen === id) && !hidden;

/** Its tab's panel, when it shows for a tab strip (APG tabs): the region stays on the section. */
const panelOf = (dom: string, id: NodeId, tab: boolean) => ({
  id: panelId(dom, id),
  ...(tab ? { role: "tabpanel", "aria-labelledby": tabId(dom, id) } : {}),
});

/** Named by its title; in an instance the host named, by its title and the instance's name. */
const regionName = (store: JaliStore, title: string, label: string | undefined, id: NodeId) =>
  label
    ? { "aria-label": store.messages.panes.within(title, label) }
    : { "aria-labelledby": titleId(store.dom.id, id) };

/** A tab strip in the header, for a pane shown as one of a group's tabs. */
function GroupLead({ group }: { group: NonNullable<Frame["group"]> }) {
  const { node, chrome } = useFrame();
  // A curated page in Single: the page tabs name the one view and choose it, so the header is visually hidden and
  // offers nothing (no tab, grip, tuck, maximise or close) that a keyboard user could land on unseen.
  const hiddenRef = useInert(chrome.header === "hidden");
  return (
    <>
      <div className="jali-bare-inert" ref={hiddenRef}>
        <TabStrip group={group} owner={node.id} />
      </div>
      {/* The shown tab's: a tab that follows a list says so, and can be kept, as a pane on its own can. */}
      {chrome.follow ? <FollowControl node={node} compact /> : null}
    </>
  );
}

/**
 * What the frame knows, for its header's parts (frame-context.ts): its own face only (another pane's title or marks
 * don't re-render it), its parts wherever its content renders (content.tsx), the content's own controls
 * (useHeaderActions), how far a narrow header has given way to keep its title, its grip, and its menu, which gives
 * focus back to what opened it (the ⋯ button, the pane for a right-click or Shift+F10), else the pane.
 */
function useFrameValue(frame: Frame, chrome: Chrome) {
  const { node } = frame;
  const store = useStore();
  const menu = useMenu<PaneMenuAt>(() => store.dom.pane(node.id));
  const face = usePaneFace(node);
  const parts = usePaneParts(node.id);
  const tools = useHasHeaderControls(parts.header);
  const headerRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrowHeader(headerRef, tools ? 2 : 1);
  const draggable = useGrip(node.id, chrome);
  const value = useMemo(
    () => ({
      node,
      frame,
      chrome,
      face,
      headerRef,
      narrow,
      slot: parts.header,
      tools,
      draggable,
      openMenu: menu.open,
    }),
    [node, frame, chrome, face, narrow, parts.header, tools, draggable, menu.open],
  );
  return { value, menu, parts };
}

export const PaneFrame = /* @__PURE__ */ memo(
  function PaneFrame({ frame, chrome, dropTarget }: Props) {
    const { node, hidden, focused, zoomed, covered, group } = frame;
    const store = useStore();
    const { value, menu, parts } = useFrameValue(frame, chrome);
    const { face, narrow } = value;
    const coveredRef = useGrow(frame);
    const isDragged = useUi((s) => s.dnd?.dragged === node.id);
    const { role, origin, boundary, badge } = usePagePlace(store, node);
    const named = useWorkspaceLabel();
    const full = useFullScreen(node.id, hidden);
    const FloatControls = partOf(store.env, "floatControls");
    const dom = store.dom.id;
    const enter = focusOnEnter(store, node.id);

    return (
      <section
        {...face.attributes}
        id={paneDomId(dom, node.id)}
        role="region"
        {...regionName(store, face.title, named.label, node.id)}
        tabIndex={-1}
        data-pane={node.id}
        data-kind={node.ref.kind}
        data-focused={flag(focused)}
        data-alone={flag(chrome.alone)}
        data-full-screen={flag(full)}
        data-framed={flag(chrome.island && !full)}
        data-zoomed={flag(zoomed)}
        data-dragged={flag(isDragged)}
        data-drop-target={flag(dropTarget)}
        data-unsaved={flag(!!face.unsaved)}
        data-activity={face.activity}
        data-origin={origin}
        data-boundary={boundary}
        data-covered={flag(covered)}
        aria-hidden={flag(covered)}
        ref={coveredRef}
        onPointerDownCapture={enter.press}
        onFocusCapture={enter.focus}
        // The pane's menu from the keyboard (Shift+F10 or the menu key), on the pane or its header: a tab opens its
        // own, and the content's keys are the app's.
        onKeyDown={(e) => {
          const at = keyMenuAt(e, store, chrome.menu);
          if (at) menu.open({ pane: node.id, ...at }, e.currentTarget);
        }}
        className={paneClass(frame, chrome, full, isDragged, dropTarget)}
        style={paneStyle(frame, full)}
      >
        {FloatControls && <FloatControls pane={node.id} />}
        <FrameContext.Provider value={value}>
          <PaneHeader>
            {group ? <GroupLead group={group} /> : <PaneTitle role={!!role} badge={badge} />}
          </PaneHeader>
        </FrameContext.Provider>
        {menu.at ? <PaneMenu at={menu.at} commands={narrow === 2} onClose={menu.close} /> : null}
        {dropTarget ? <DropZoneLabel paneId={node.id} /> : null}
        <NotInResults node={node} />
        <PaneOutlet frame={frame} parts={parts} panel={panelOf(dom, node.id, !!group)} />
      </section>
    );
  },
  (a, b) => {
    if (a.chrome !== b.chrome || a.dropTarget !== b.dropTarget) return false;
    // Hidden frames get fresh geometry on reveal. A covered frame still draws during zoom.
    const before =
      a.frame.hidden && !a.frame.covered ? { ...a.frame, rect: b.frame.rect } : a.frame;
    return sameFrame(before, b.frame);
  },
);
