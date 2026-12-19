import {
  paneDomId,
  viewOf,
  sameFrame,
  type Frame,
  type JaliStore,
  type Chrome,
} from "@jali/core/adapter";
import type { NodeId, PaneNode, Rect } from "@jali/core";
import {
  memo,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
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
import { FrameContext, LiveRectsContext, useFrame, type LiveRects } from "./frame-context";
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
  isDragged?: boolean;
  fullScreen?: boolean;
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
function paneStyle(
  { rect, hidden, covered }: Frame,
  full: boolean,
  liveRect?: Rect,
): CSSProperties {
  if (full) return { position: "fixed", inset: 0 };
  const r = liveRect ?? rect;
  return {
    left: r.x,
    top: r.y,
    width: r.width,
    height: r.height,
    display: hidden && !covered ? "none" : undefined,
  };
}

function playGrow(pane: HTMLElement, was: Frame, frame: Frame, fromRect: Rect, toRect: Rect) {
  if (was.covered || was.hidden || was.zoomed) return;
  if (frame.zoomed && was.strip === undefined) {
    const { x, y, width, height } = fromRect;
    return play(pane, {
      clipPath: [
        `inset(${y}px ${toRect.width - x - width}px ${toRect.height - y - height}px ${x}px)`,
        "inset(-3rem)",
      ],
    });
  }
  if (frame.covered) return play(pane, { visibility: ["visible", "visible"] });
}

/**
 * Maximised from a tile it was showing, the pane grows out of it: the tile, as a clip of the maximised box (at 0, 0),
 * opens to the whole. Only the clip moves, so the content is laid out once, at full size, and no frame lays it out
 * again. The panes it covers stay in sight under it until it has grown; restoring is at once. Not from a row that
 * scrolls, whose rect is along its content rather than where it shows.
 */
function useGrow(frame: Frame, full: boolean, liveRects: LiveRects | null) {
  const el = useRef<HTMLElement | null>(null);
  const last = useRef(frame);
  const id = frame.node.id;
  const setRef = useCallback(
    (node: HTMLElement | null) => {
      const prev = el.current;
      el.current = node;
      if (!liveRects) return;
      if (node) liveRects.els.set(id, node);
      else if (prev && liveRects.els.get(id) === prev) {
        liveRects.els.delete(id);
        liveRects.painted.delete(id);
      }
    },
    [id, liveRects],
  );
  useIsomorphicLayoutEffect(() => {
    // The section is always there (hidden is display: none), and on mount `was` is `frame`, which plays nothing.
    const was = last.current;
    const fromRect = liveRects?.painted.get(id) ?? was.rect;
    const toRect = liveRects?.next.get(id) ?? frame.rect;
    last.current = frame;
    const pane = el.current!;
    pane.inert = frame.covered;
    // Sync painted rect whenever PaneFrame itself commits inline styles.
    if (liveRects && !full && (!frame.hidden || frame.covered)) liveRects.painted.set(id, toRect);
    return playGrow(pane, was, frame, fromRect, toRect);
  }, [frame, full, id, liveRects]);
  return setRef;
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
  const hasPage = !!store.env.page;
  const page = useUi((s) => !!s.page, undefined, hasPage);
  const boundary = useUi((s) => s.settings.boundary, undefined, hasPage);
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
      {chrome.follow && (node.linkedTo || node.kept) ? <FollowControl node={node} compact /> : null}
    </>
  );
}

/**
 * What the frame knows, for its header's parts (frame-context.ts): its own face only (another pane's title or marks
 * don't re-render it), its parts wherever its content renders (content.tsx), the content's own controls
 * (useHeaderActions), how far a narrow header has given way to keep its title, its grip, and its menu, which gives
 * focus back to what opened it (the ⋯ button, the pane for a right-click or Shift+F10), else the pane.
 */
function useFrameValue(frame: Frame, chrome: Chrome, full: boolean) {
  const { node } = frame;
  const store = useStore();
  const menu = useMenu<PaneMenuAt>(() => store.dom.pane(node.id));
  const face = usePaneFace(node);
  const parts = usePaneParts(node.id);
  const tools = useHasHeaderControls(parts.header);
  const headerRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrowHeader(
    headerRef,
    tools ? 2 : 1,
    !!frame.group,
    frame.group ? frame.group.active : face.title,
  );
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
      full,
      openMenu: menu.open,
    }),
    [node, frame, chrome, face, narrow, parts.header, tools, draggable, full, menu.open],
  );
  return { value, menu, parts };
}

export const PaneFrame = /* @__PURE__ */ memo(
  function PaneFrame({ frame, chrome, dropTarget, isDragged = false, fullScreen = false }: Props) {
    const { node, hidden, focused, zoomed, covered, group } = frame;
    const store = useStore();
    const liveRects = useContext(LiveRectsContext);
    const full = fullScreen && !hidden;
    const { value, menu, parts } = useFrameValue(frame, chrome, full);
    const { face, narrow } = value;
    const coveredRef = useGrow(frame, full, liveRects);
    const { role, origin, boundary, badge } = usePagePlace(store, node);
    const named = useWorkspaceLabel();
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
        style={paneStyle(frame, full, liveRects?.next.get(node.id))}
      >
        {FloatControls && <FloatControls pane={node.id} />}
        <FrameContext.Provider value={value}>
          <PaneHeader>
            {group ? <GroupLead group={group} /> : <PaneTitle role={!!role} badge={badge} />}
          </PaneHeader>
        </FrameContext.Provider>
        {menu.at ? <PaneMenu at={menu.at} commands={narrow === 2} onClose={menu.close} /> : null}
        {dropTarget ? <DropZoneLabel paneId={node.id} /> : null}
        {node.linkedTo ? <NotInResults node={node} /> : null}
        <PaneOutlet frame={frame} parts={parts} panel={panelOf(dom, node.id, !!group)} />
      </section>
    );
  },
  (a, b) =>
    a.chrome === b.chrome &&
    a.dropTarget === b.dropTarget &&
    a.isDragged === b.isDragged &&
    a.fullScreen === b.fullScreen &&
    // Geometry-only rect updates are painted directly onto `<section>` by `Panes`, so frames stay untouched on resize.
    sameFrame({ ...a.frame, rect: b.frame.rect }, b.frame),
);
