/**
 * The panes on screen: the layout's element (measured, moved, announced), every frame where placement() puts it, and
 * what goes with the presentation: tiled, the dividers, the rows that scroll, the drag layer and a page's ⌥ preview;
 * one pane at a time, the switcher and stacked view's divider or fold. Each pane's content renders once, in a flat
 * list, whatever frame shows it (pane/content.tsx).
 */
import { useEffect, useRef, useState } from "react";
import type { NodeId, Rect, ViewState } from "@jali/core";
import {
  chromeOf,
  currentPane,
  keepPaneFocus,
  placement,
  type Chrome,
  type Frame,
  type JaliStore,
  type Model,
  type ModelGeometry,
  type Placement,
  type UiState,
} from "@jali/core/adapter";

type LayoutBox = Placement["bleed"];
import { PaneSwitcher } from "../switcher/PaneSwitcher";
import { Peek } from "../peek/Peek";
import { DividerLayer } from "../dividers/DividerLayer";
import { PaneFrame } from "../pane/PaneFrame";
import { LiveRectsContext, type LiveRects } from "../pane/frame-context";
import { ContentHosts, PaneContent, useContentHosts } from "../pane/content";
import { cx, paintRect } from "../dom/attrs";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useDirectGeometry, useUi } from "../state/select";
import { useStore, type ReactJaliStore } from "../state/context";
import { useHydrated } from "../state/ssr";
import { PAGE_PARTS } from "../page/contract";
import { useUniqueName, useWorkspaceLabel } from "../a11y/landmark";
import { FoldLine, StackDivider, useKeyboardUp } from "./Stacked";
import { Strip, useFocusIntoStrip } from "./Scroller";
import { useEngaged, useMeasure } from "./element";
import { useReshapeMotion } from "./motion";
import { DragLayer } from "./DragLayer";
import { useFoldAnnouncements, useStackAnnouncement } from "./announce";
import { useFullScreen } from "./fullscreen";

/** A data-* flag on the layout: present and empty when on, absent when off. */
const mark = (on: unknown) => (on ? "" : undefined);

/** The workspace's accessible name: by <JaliRoot aria-label>, a heading it points at, createJali({ label }), or Jali's
 *  own word. Unique on the page. */
function useLayoutName(store: JaliStore) {
  const named = useWorkspaceLabel();
  const name = named.by ? undefined : (named.label ?? store.messages.panes.label);
  useUniqueName(named.by ?? name!);
  return { label: name, by: named.by };
}

/** Keep DOM focus on the focused pane after structural changes (focus is never lost), but only once the person has
 *  been in this instance: mounting one, or a change while they are elsewhere on the page, leaves their place alone. */
function useKeepFocus(store: JaliStore, m: ModelGeometry, view: ViewState) {
  const engaged = useEngaged(store);
  useEffect(() => {
    if (!store.focusHeld()) keepPaneFocus(store.dom, view.focused, { fromBody: engaged.current });
  }, [store, engaged, view.focused, view.zoomed, m.onePane, m.layout]);
}

const layoutClass = (single: boolean, sliding: boolean) =>
  cx("jali-layout", single && "is-one-pane", sliding && !single && "is-reshaping");

/** The frames of a row or of the whole layout, each with its drop target. */
function Frames(props: {
  frames: Frame[];
  chrome: Chrome;
  dropTarget: NodeId | null | undefined;
  dragged?: NodeId | null | undefined;
  fullScreen?: NodeId | undefined;
}) {
  return props.frames.map((f) => (
    <PaneFrame
      key={f.node.id}
      frame={f}
      chrome={props.chrome}
      dropTarget={props.dropTarget === f.node.id}
      isDragged={props.dragged === f.node.id}
      fullScreen={props.fullScreen === f.node.id}
    />
  ));
}

/**
 * What only tiled panes have: the dividers; the rows that scroll sideways, their panes and dividers inside an element
 * the browser scrolls; the drag layer; and a curated page's ⌥ preview (its parts bring it, definePage), never during
 * a drag. Where a drag would land, not where its pointer is: the pointer is DragLayer's.
 */
function TiledLayer({
  m,
  placed,
  chrome,
  zoomed,
  dropTarget,
  dragged,
  fullScreen,
}: {
  m: ModelGeometry;
  placed: Placement;
  chrome: Chrome;
  zoomed: NodeId | undefined;
  dropTarget: NodeId | null | undefined;
  dragged: NodeId | null | undefined;
  fullScreen: NodeId | undefined;
}) {
  const store = useStore();
  const Ghost = store.env.page?.[PAGE_PARTS]?.Ghost;
  const ghost = useUi((s) => s.ghost, undefined, !!Ghost);
  return (
    <>
      <DividerLayer resolved={m.resolved} />
      {m.content.scrollers.map((s) => (
        <Strip key={s.id} strip={s} zoomed={!!zoomed && s.paneIds.includes(zoomed)}>
          <Frames
            frames={placed.frames.filter((f) => f.strip === s.id)}
            chrome={chrome}
            dropTarget={dropTarget}
            dragged={dragged}
            fullScreen={fullScreen}
          />
          <DividerLayer resolved={m.resolved} strip={s} />
        </Strip>
      ))}
      {dragged ? <DragLayer m={m} /> : null}
      {Ghost && ghost && !dragged ? <Ghost role={ghost} /> : null}
    </>
  );
}

/** Stacked view's parts (one pane at a time, two linked panes): the fold's hairline, or the divider between them. */
function StackParts({ m, placed }: { m: ModelGeometry; placed: Placement }) {
  const store = useStore();
  const { inner, divider } = placed;
  const hinge = m.stacked?.hinge;
  return (
    <>
      {hinge ? <FoldLine hinge={hinge} origin={inner} /> : null}
      {divider ? (
        <StackDivider
          m={m}
          at={divider}
          setRatio={(stackShare) => store.set({ stackShare })}
          height={inner.height}
        />
      ) : null}
    </>
  );
}

/**
 * Where everything goes: the layout's geometry, view and area (not a live title: each frame, tab and the drag chip
 * reads its own), a curated page's mode (in Single, its tabs name and choose the one view, so the pane's header is
 * hidden), and stacked view's inputs (a portrait phone, phone.stack: two linked panes unless the keyboard is up, the
 * top one's share once the person moves the divider; both the store's, so the public model places the panes as they
 * are drawn). Then every frame's final rect, its chrome and stacked view's divider, from one calculation.
 */
function paintLivePane(live: LiveRects, id: NodeId, rect: Rect) {
  const el = live.els.get(id);
  if (el) live.painted.set(id, paintRect(el, rect, live.painted.get(id)));
}

function canPaintTiled(s: UiState, m: Model, live: LiveRects): boolean {
  if (s.view.zoomed || m.onePane || m.visible.length < 2 || !live.inner) return false;
  return m.resolved.panes.every((b) => b.hidden || live.els.has(b.id));
}

function paintTiledPanes(s: UiState, m: Model, live: LiveRects): boolean {
  if (!canPaintTiled(s, m, live) || (live.paintDividers && !live.paintDividers(m))) return false;
  const { inset } = m.env.spacing;
  paintRect(live.inner!, { x: inset, y: inset, width: s.area.width, height: s.area.height });
  for (const b of m.resolved.panes) {
    live.next.set(b.id, b.rect);
    if (!b.hidden && s.fullScreen !== b.id) paintLivePane(live, b.id, b.rect);
  }
  live.room = `${s.area.width}x${s.area.height}`;
  return true;
}

function usePlacement(store: JaliStore, onPaint: (s: UiState, m: Model) => boolean) {
  const { m, area } = useDirectGeometry(onPaint);
  const view = useUi((s) => s.view);
  const page = useUi((s) => s.page?.mode);
  useKeyboardUp(store, m.onePane && !page && !!m.stacked && !m.stacked.hinge);
  const keyboardUp = useUi((s) => !!s.keyboardUp);
  const share = useUi((s) => s.stackShare);
  const placed = placement(m, view, { area, page: !!page, keyboardUp, share });
  return { m, view, area, page, placed, chrome: chromeOf(placed, page === "single") };
}

/**
 * The layout's element as it lives: measured into the core (once its panes hydrate, for an instance that hydrates a
 * server's HTML, read on its first render), its reshape motion, the browser's full screen, what the room changing
 * says, focus kept on the focused pane and brought into its row. Each pane's content renders once in a flat list
 * (content.tsx), but not while hydrating, when it is inside the frames.
 */
function useLayoutElement(
  store: ReactJaliStore,
  where: ReturnType<typeof usePlacement>,
  live: LiveRects,
) {
  const { m, view, area, placed } = where;
  const hydrating = useRef(!useHydrated()).current;
  const ref = useMeasure(store, hydrating);
  const sliding = useReshapeMotion(useUi((s) => s.reshapes));
  useFullScreen(store);
  useFoldAnnouncements(store, m, area, live);
  useStackAnnouncement(store, m, placed.stacked);
  useKeepFocus(store, m, view);
  useFocusIntoStrip(store, m);
  const hosts = useContentHosts(store, !hydrating);
  const { keep } = hosts;
  const framesRef = useRef(placed.frames);
  framesRef.current = placed.frames;
  useEffect(() => {
    keep(new Set(framesRef.current.map((f) => f.node.id)));
  }, [keep, m.layout]);
  return { ref, sliding, hosts };
}

/** The layout's data-* marks: one pane at a time, stacked, its fold, a pane in full screen, alone, zoomed. */
function layoutMarks(m: ModelGeometry, view: ViewState, placed: Placement, fullScreen: boolean) {
  const { stacked } = placed;
  return {
    "data-one-pane": mark(m.onePane),
    "data-stacked": mark(stacked),
    "data-fold": stacked ? m.stacked?.hinge?.axis : undefined,
    "data-full-screen": mark(fullScreen),
    "data-alone": mark(placed.alone),
    "data-zoomed": mark(!m.onePane && view.zoomed),
  };
}

/** The pane switcher, one pane at a time outside a curated page (its tabs choose the view there); in stacked view, both
 *  panes on screen are in view. */
function Switcher({ m, view, stacked }: { m: ModelGeometry; view: ViewState; stacked: boolean }) {
  const pair = stacked ? m.stacked : undefined;
  return (
    <PaneSwitcher
      panes={m.onScreen}
      current={currentPane(m, view)}
      inView={pair ? [pair.top, pair.bottom] : undefined}
    />
  );
}

const skipPaint = (f: Frame, fullScreenId: NodeId | undefined) =>
  (f.hidden && !f.covered) || (fullScreenId === f.node.id && !f.hidden);

/** Keeps a stable live-rect registry and paints changed pane boxes directly before paint. */
function useLiveRects(
  live: LiveRects,
  frames: Frame[],
  fullScreenId: NodeId | undefined,
  bleed: LayoutBox,
): void {
  for (const f of frames) live.next.set(f.node.id, f.rect);
  useIsomorphicLayoutEffect(() => {
    if (live.inner)
      paintRect(live.inner, {
        x: bleed.left,
        y: bleed.top,
        width: bleed.width,
        height: bleed.height,
      });
    const seen = new Set<NodeId>();
    for (const f of frames) {
      seen.add(f.node.id);
      if (!skipPaint(f, fullScreenId)) paintLivePane(live, f.node.id, f.rect);
    }
    for (const id of live.next.keys()) {
      if (!seen.has(id)) {
        live.next.delete(id);
        live.painted.delete(id);
      }
    }
  });
}

/** The pane in full screen, when it is in the layout or an open dock. */
function useFullScreenState(store: ReactJaliStore, m: ModelGeometry) {
  const id = useUi((s) => s.fullScreen);
  const inDock = useUi(
    (s) => !!s.fullScreen && !!store.env.docks?.open(s, s.fullScreen),
    undefined,
    !!store.env.docks,
  );
  return { id, active: !!id && (!!m.pane(id) || inDock) };
}

/** Active drag state when more than one pane is on screen. */
function useDragProps(single: boolean) {
  const mode = single ? false : "live";
  const target = useUi((s) => s.dnd?.target, undefined, mode);
  const dragged = useUi((s) => s.dnd?.dragged, undefined, mode);
  return single ? { target: undefined, dragged: undefined } : { target, dragged };
}

/** The panes: the layout, its dividers, tabs, the peek sheet and drop previews. */
export function Panes() {
  const store = useStore();
  const [liveRects] = useState<LiveRects>(() => ({
    next: new Map(),
    painted: new Map(),
    els: new Map(),
    inner: null,
    room: null,
  }));
  const where = usePlacement(store, (s, m) => paintTiledPanes(s, m, liveRects));
  const { m, view, page, placed, chrome } = where;
  const full = useFullScreenState(store, m);
  const { frames, stacked } = placed;
  // Sync initial painted rects before `useMeasure` runs so an immediate mount measurement isn't overwritten.
  useLiveRects(liveRects, frames, full.id, placed.bleed);
  const { ref, sliding, hosts } = useLayoutElement(store, where, liveRects);
  const name = useLayoutName(store);
  // One pane on screen: no drop targets, dividers, strips or drag layer, and no zoom to say.
  const single = m.onePane;
  const dnd = useDragProps(single);
  // A labelled region inside the host's page, or the page's main landmark when the host says Jali is the whole app.
  const Landmark = store.env.landmark === "main" ? "main" : "section";
  const at = hosts.get;

  return (
    <LiveRectsContext.Provider value={liveRects}>
      <ContentHosts.Provider value={at}>
        <Landmark
          className={layoutClass(single, sliding)}
          ref={ref}
          aria-label={name.label}
          aria-labelledby={name.by}
          {...layoutMarks(m, view, placed, full.active)}
          data-page={page}
        >
          {single && !page ? <Switcher m={m} view={view} stacked={stacked} /> : null}
          <div
            className="jali-layout-inner"
            ref={(el) => {
              liveRects.inner = el;
            }}
            style={placed.bleed}
          >
            <Frames
              frames={frames.filter((f) => !f.strip)}
              chrome={chrome}
              dropTarget={dnd.target}
              dragged={dnd.dragged}
              fullScreen={full.id}
            />
            {single ? null : (
              <TiledLayer
                m={m}
                placed={placed}
                chrome={chrome}
                zoomed={view.zoomed}
                dropTarget={dnd.target}
                dragged={dnd.dragged}
                fullScreen={full.id}
              />
            )}
            {stacked ? <StackParts m={m} placed={placed} /> : null}
            <Peek presentation={placed.presentation} />
          </div>
          {at
            ? frames.map((f) => <PaneContent key={f.node.id} frame={f} at={at(f.node.id)} />)
            : null}
        </Landmark>
      </ContentHosts.Provider>
    </LiveRectsContext.Provider>
  );
}
