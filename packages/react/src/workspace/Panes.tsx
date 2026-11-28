import { useEffect, useRef } from "react";
import type { NodeId, ViewState } from "@jali/core";
import { FoldLine, StackDivider, useKeyboardUp, useStackAnnouncement } from "./Stacked";
import {
  keepPaneFocus,
  ALONE_CHROME,
  CHROME,
  currentPane,
  placement,
  type Chrome,
  type Frame,
  type JaliStore,
  type ModelGeometry,
  type Placement,
} from "@jali/core/adapter";
import { PaneSwitcher } from "../chrome/PaneSwitcher";
import { Peek } from "../chrome/Peek";
import { DividerLayer } from "../dividers/DividerLayer";
import { PaneFrame } from "../pane/PaneFrame";
import { ContentHosts, PaneContent, useContentHosts } from "../pane/content";
import { Strip, useFocusIntoStrip } from "./Scroller";
import { useGeometry, useUi } from "../state/select";
import { useStore, type ReactJaliStore } from "../state/context";
import { useHydrated } from "../state/ssr";
import { PAGE_PARTS } from "../page/contract";
import { useUniqueName, useWorkspaceLabel } from "../a11y/landmark";
import { useEngaged, useMeasure } from "./element";
import { useFoldAnnouncements } from "./announce";
import { useReshapeMotion } from "./motion";
import { DragLayer } from "./DragLayer";
import { useFullScreen } from "./fullscreen";

/** A data-* flag on the layout: present and empty when on, absent when off. */
const mark = (on: unknown) => (on ? "" : undefined);

/** The layout's inputs for the stacked view (a portrait phone, phone.stack) and a curated page's mode. */
function useStackInputs(store: JaliStore) {
  // A curated page in Single mode shows one view under its tabs: the tabs name it, so the pane has no header.
  const page = useUi((s) => s.page?.mode);
  // Stacked view (a portrait phone, phone.stack): two linked panes, unless the keyboard is up. Both are the store's,
  // so the public model places the panes as they are drawn.
  useKeyboardUp(store);
  const keyboardUp = useUi((s) => !!s.keyboardUp);
  // The top pane's share once the person moves the divider; until then the kinds' heights decide it.
  const share = useUi((s) => s.stackShare);
  return { page, keyboardUp, share };
}

/** One pane on screen, tiled, is quiet, as a plain tab strip would be (ALONE_CHROME). */
const chromeOf = (single: boolean, alone: boolean): Chrome =>
  single ? CHROME.onePane : alone ? ALONE_CHROME : CHROME.tiled;

/** The workspace's accessible name: by <JaliRoot aria-label>, a heading it points at, createJali({ label }), or Jali's
 *  own word. Unique on the page. */
function useLayoutName(store: JaliStore) {
  const named = useWorkspaceLabel();
  const name = named.by ? undefined : (named.label ?? store.messages.panes.label);
  useUniqueName(named.by ?? name!);
  return { label: name, by: named.by };
}

const layoutClass = (single: boolean, sliding: boolean) =>
  ["jali-layout", single && "is-one-pane", sliding && !single && "is-reshaping"]
    .filter(Boolean)
    .join(" ");

/** The frames of a row or of the whole layout, each with its drop target. */
function Frames(props: { frames: Frame[]; chrome: Chrome; dropTarget: NodeId | null | undefined }) {
  return props.frames.map((f) => (
    <PaneFrame
      key={f.node.id}
      frame={f}
      chrome={props.chrome}
      dropTarget={props.dropTarget === f.node.id}
    />
  ));
}

/** The tiled layout's dividers, and its rows that scroll sideways: their panes and dividers inside an element the
 *  browser scrolls. None in single view. */
function TiledRows(props: {
  on: boolean;
  m: ModelGeometry;
  zoomed: NodeId | undefined;
  placed: Frame[];
  chrome: Chrome;
  dropTarget: NodeId | null | undefined;
}) {
  const { zoomed } = props;
  if (!props.on) return null;
  return (
    <>
      <DividerLayer />
      {props.m.content.scrollers.map((s) => (
        <Strip key={s.id} strip={s} zoomed={!!zoomed && s.paneIds.includes(zoomed)}>
          <Frames
            frames={props.placed.filter((f) => f.strip === s.id)}
            chrome={props.chrome}
            dropTarget={props.dropTarget}
          />
          <DividerLayer strip={s} />
        </Strip>
      ))}
    </>
  );
}

/** The stacked view's fold line or divider, whichever it has. */
function StackParts(props: {
  m: ModelGeometry;
  placed: Placement;
  stacked: boolean;
  setRatio: (share: number) => void;
}) {
  const { m, stacked } = props;
  const { inner, divider } = props.placed;
  return (
    <>
      {stacked && m.stacked?.hinge ? <FoldLine hinge={m.stacked.hinge} origin={inner} /> : null}
      {divider ? (
        <StackDivider m={m} at={divider} setRatio={props.setRatio} height={inner.height} />
      ) : null}
    </>
  );
}

/** The pane switcher, in single view outside a curated page (its tabs choose the view there). */
function Switcher(props: { m: ModelGeometry; view: ViewState; stacked: boolean; on: boolean }) {
  const { m, stacked } = props;
  if (!props.on) return null;
  return (
    <PaneSwitcher
      panes={m.onScreen}
      current={currentPane(m, props.view)}
      inView={stacked && m.stacked ? [m.stacked.top, m.stacked.bottom] : undefined}
    />
  );
}

/** A curated page's ⌥ preview, which its parts bring (definePage). */
const ghostOf = (store: ReactJaliStore) => store.env.profile?.[PAGE_PARTS]?.Ghost;

/** The stacked view's fold, as data-fold says it. */
const foldOf = (m: ModelGeometry, stacked: boolean) =>
  stacked ? m.stacked?.hinge?.axis : undefined;

/** A labelled region inside the host's page, or the page's main landmark when the host says Jali is the whole app. */
const landmarkOf = (store: JaliStore) => (store.env.landmark === "main" ? "main" : "section");

/** Each pane's content, rendered once in this flat list whatever frame shows it (content.tsx). */
function Contents(props: { frames: Frame[]; get: ReturnType<typeof useContentHosts>["get"] }) {
  const { get } = props;
  if (!get) return null;
  return props.frames.map((f) => <PaneContent key={f.node.id} frame={f} at={get(f.node.id)} />);
}

/** The layout's geometry, view and area. Not for a live title: each frame, tab and the drag chip reads its own. */
function useWhere() {
  const m = useGeometry();
  const view = useUi((s) => s.view);
  const area = useUi((s) => s.area);
  return { m, view, area };
}

/** The layout's element: its reshape motion, its measuring, full screen, the fold's announcements, and focus kept on
 *  the focused pane. */
function useLayoutElement(
  store: JaliStore,
  m: ModelGeometry,
  view: ViewState,
  area: { width: number; height: number },
) {
  const sliding = useReshapeMotion(useUi((s) => s.reshapes));
  const hydrated = useHydrated();
  const ref = useMeasure(store);
  useFullScreen(store, m);
  const fullScreen = useFullScreenShown(m);
  useFoldAnnouncements(store, m, area);
  useKeepFocus(store, m, view);
  return { sliding, hydrated, ref, fullScreen };
}

/** What follows the placement: the stacked view's announcement, focus into a strip, and each pane's content, rendered
 *  once in a flat list whatever frame shows it (content.tsx). Not while hydrating a server's HTML, which has the
 *  content inside the frames. */
function usePlacedContent(
  store: ReactJaliStore,
  m: ModelGeometry,
  placed: Placement,
  hydrated: boolean,
) {
  useStackAnnouncement(store, m, placed.stacked);
  useFocusIntoStrip(store);
  const hosts = useContentHosts(store, useRef(hydrated).current);
  useEffect(() => hosts.keep(new Set(placed.frames.map((f) => f.node.id))));
  return hosts;
}

/** Where a drag would land, not where its pointer is (the pointer is DragLayer's), and the page's ⌥ preview. */
function useDrag() {
  const dropTarget = useUi((s) => s.dnd?.target);
  const dragging = useUi((s) => !!s.dnd);
  const ghost = useUi((s) => s.ghost);
  return { dropTarget, dragging, ghost };
}

/** A pane is in full screen, and is in the layout. */
const useFullScreenShown = (m: ModelGeometry) =>
  useUi((s) => !!s.fullScreen && !!m.pane(s.fullScreen));

/** Keep DOM focus on the focused pane after structural changes (focus is never lost), but only once the person has
 *  been in this instance: mounting one, or a change while they are elsewhere on the page, leaves their place alone. */
function useKeepFocus(store: JaliStore, m: ModelGeometry, view: ViewState) {
  const engaged = useEngaged(store);
  useEffect(() => {
    if (!store.focusHeld) keepPaneFocus(store.dom, view.focused, { fromBody: engaged.current });
    // Keeps focus when the focused pane or the layout changes; the store and the flag are read as they are then.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [view.focused, m.layout]);
}

/** A curated page's ⌥ preview, which its parts bring (definePage): never in single view or during a drag. */
function GhostPreview(props: { store: ReactJaliStore; role: string | null; on: boolean }) {
  const Ghost = ghostOf(props.store);
  if (!Ghost || !props.role || !props.on) return null;
  return <Ghost role={props.role} />;
}

/** The panes: the layout, its dividers, tabs, the shelf, the peek sheet and drop previews. */
export function Panes() {
  const store = useStore();
  const { m, view, area } = useWhere();
  const { dropTarget, dragging, ghost } = useDrag();
  const { sliding, hydrated, ref, fullScreen } = useLayoutElement(store, m, view, area);

  const single = m.onePane;
  const { page, keyboardUp, share } = useStackInputs(store);
  const setStackRatio = (stackShare: number) => store.set({ stackShare });
  // Every frame's final rect and the divider, from one calculation (placement.ts).
  const placed = placement(m, view, { area, page: !!page, keyboardUp, share });
  const { presentation: mode, alone, stacked, frames } = placed;
  const chrome = chromeOf(single, alone);
  const hosts = usePlacedContent(store, m, placed, hydrated);

  const Landmark = landmarkOf(store);
  const name = useLayoutName(store);
  // One pane on screen: no drop targets, dividers, strips or drag layer, and no zoom to say.
  const tiled = !single;
  return (
    <ContentHosts.Provider value={hosts.get}>
      <Landmark
        className={layoutClass(single, sliding)}
        ref={ref}
        aria-label={name.label}
        aria-labelledby={name.by}
        data-one-pane={mark(single)}
        data-stacked={mark(stacked)}
        data-fold={foldOf(m, stacked)}
        data-full-screen={mark(fullScreen)}
        data-alone={mark(alone)}
        data-zoomed={mark(tiled && view.zoomed)}
        data-page={page}
      >
        <Switcher m={m} view={view} stacked={stacked} on={single && !page} />
        <div className="jali-layout-inner" style={placed.bleed}>
          <Frames
            frames={frames.filter((f) => !f.strip)}
            chrome={chrome}
            dropTarget={tiled ? dropTarget : undefined}
          />
          <TiledRows
            on={tiled}
            m={m}
            zoomed={view.zoomed}
            placed={frames}
            chrome={chrome}
            dropTarget={dropTarget}
          />
          <StackParts m={m} placed={placed} stacked={stacked} setRatio={setStackRatio} />
          {tiled && <DragLayer m={m} />}
          <GhostPreview store={store} role={ghost} on={tiled && !dragging} />
          <Peek presentation={mode} />
        </div>
        <Contents frames={frames} get={hosts.get} />
      </Landmark>
    </ContentHosts.Provider>
  );
}
