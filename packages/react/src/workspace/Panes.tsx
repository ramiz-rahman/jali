/**
 * The panes on screen: the layout's element (measured, moved, announced), every frame where placement() puts it, and
 * what goes with the presentation: tiled, the dividers, the rows that scroll, the drag layer and a page's ⌥ preview;
 * one pane at a time, the switcher and stacked view's divider or fold. Each pane's content renders once, in a flat
 * list, whatever frame shows it (pane/content.tsx).
 */
import { useEffect, useRef } from "react";
import type { NodeId, Rect, ViewState } from "@jali/core";
import {
  chromeOf,
  currentPane,
  keepPaneFocus,
  placement,
  type Chrome,
  type Frame,
  type JaliStore,
  type ModelGeometry,
  type Placement,
} from "@jali/core/adapter";
import { PaneSwitcher } from "../switcher/PaneSwitcher";
import { Peek } from "../peek/Peek";
import { DividerLayer } from "../dividers/DividerLayer";
import { PaneFrame } from "../pane/PaneFrame";
import { LiveRectsContext, type LiveRects } from "../pane/frame-context";
import { ContentHosts, PaneContent, useContentHosts } from "../pane/content";
import { paintRect } from "../dom/attrs";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useGeometry, useUi } from "../state/select";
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
    // Keeps focus when the focused pane, zoom, one-pane mode (dividers unmounting, #104) or layout changes.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [view.focused, view.zoomed, m.onePane, m.layout]);
}

const layoutClass = (single: boolean, sliding: boolean) =>
  ["jali-layout", single && "is-one-pane", sliding && !single && "is-reshaping"]
    .filter(Boolean)
    .join(" ");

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
  dragged,
  fullScreen,
}: {
  m: ModelGeometry;
  placed: Placement;
  chrome: Chrome;
  zoomed: NodeId | undefined;
  dragged: NodeId | null | undefined;
  fullScreen: NodeId | undefined;
}) {
  const store = useStore();
  const dropTarget = useUi((s) => s.dnd?.target);
  const dragging = useUi((s) => !!s.dnd);
  const ghost = useUi((s) => s.ghost);
  const Ghost = store.env.page?.[PAGE_PARTS]?.Ghost;
  return (
    <>
      <DividerLayer />
      {m.content.scrollers.map((s) => (
        <Strip key={s.id} strip={s} zoomed={!!zoomed && s.paneIds.includes(zoomed)}>
          <Frames
            frames={placed.frames.filter((f) => f.strip === s.id)}
            chrome={chrome}
            dropTarget={dropTarget}
            dragged={dragged}
            fullScreen={fullScreen}
          />
          <DividerLayer strip={s} />
        </Strip>
      ))}
      <DragLayer m={m} />
      {Ghost && ghost && !dragging ? <Ghost role={ghost} /> : null}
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
function usePlacement(store: JaliStore) {
  const m = useGeometry();
  const view = useUi((s) => s.view);
  const area = useUi((s) => s.area);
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
function useLayoutElement(store: ReactJaliStore, where: ReturnType<typeof usePlacement>) {
  const { m, view, area, placed } = where;
  const hydrating = useRef(!useHydrated()).current;
  const ref = useMeasure(store, hydrating);
  const sliding = useReshapeMotion(useUi((s) => s.reshapes));
  useFullScreen(store, m);
  useFoldAnnouncements(store, m, area);
  useStackAnnouncement(store, m, placed.stacked);
  useKeepFocus(store, m, view);
  useFocusIntoStrip(store);
  const hosts = useContentHosts(store, !hydrating);
  useEffect(() => {
    hosts.keep(new Set(placed.frames.map((f) => f.node.id)));
    // Hosts only come or go when the layout tree changes.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [m.layout]);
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

/** Keeps a stable live-rect registry and paints changed pane boxes directly before paint. */
function useLiveRects(frames: Frame[], fullScreenId: NodeId | undefined): LiveRects {
  const ref = useRef<LiveRects | null>(null);
  if (!ref.current)
    ref.current = { next: new Map<NodeId, Rect>(), painted: new Map(), els: new Map() };
  const live = ref.current;
  for (const f of frames) live.next.set(f.node.id, f.rect);
  useIsomorphicLayoutEffect(() => {
    const seen = new Set<NodeId>();
    for (const f of frames) {
      const id = f.node.id;
      seen.add(id);
      if ((f.hidden && !f.covered) || (fullScreenId === id && !f.hidden)) continue;
      const el = live.els.get(id);
      if (el) live.painted.set(id, paintRect(el, f.rect, live.painted.get(id)));
    }
    for (const id of live.next.keys()) {
      if (seen.has(id)) continue;
      live.next.delete(id);
      live.painted.delete(id);
    }
  });
  return live;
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
  const target = useUi((s) => s.dnd?.target, undefined, !single);
  const dragged = useUi((s) => s.dnd?.dragged, undefined, !single);
  return single ? { target: undefined, dragged: undefined } : { target, dragged };
}

/** The panes: the layout, its dividers, tabs, the peek sheet and drop previews. */
export function Panes() {
  const store = useStore();
  const where = usePlacement(store);
  const { m, view, page, placed, chrome } = where;
  const { ref, sliding, hosts } = useLayoutElement(store, where);
  const name = useLayoutName(store);
  const full = useFullScreenState(store, m);
  // One pane on screen: no drop targets, dividers, strips or drag layer, and no zoom to say.
  const single = m.onePane;
  const dnd = useDragProps(single);
  // A labelled region inside the host's page, or the page's main landmark when the host says Jali is the whole app.
  const Landmark = store.env.landmark === "main" ? "main" : "section";
  const { frames, stacked } = placed;
  const at = hosts.get;
  const liveRects = useLiveRects(frames, full.id);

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
          <div className="jali-layout-inner" style={placed.bleed}>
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
