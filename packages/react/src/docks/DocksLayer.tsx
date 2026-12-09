import {
  hostFor,
  observeResize,
  paneDomId,
  type DockDefinition,
  type DockEdge,
  type DockPlace,
  type DocksLayout,
  type JaliStore,
  type NodeId,
  type PaneNode,
} from "@jali/core/adapter";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useHydrated } from "../state/ssr";
import { flag } from "../dom/attrs";
import { partOf } from "../features/feature-parts";
import { PaneBody } from "../pane/PaneBody";
import { focusOnEnter } from "../pane/content";
import { usePaneFace } from "../pane/face";
import { createHeaderSlot } from "../pane/header-slot";
import { useInert } from "../pane/inert";
import { usePoppedOut } from "../pane/popped";
import { useStore } from "../state/context";
import { useGeometry, useUi } from "../state/select";
import { DockDivider } from "./DockDivider";
import { DockHeader } from "./DockHeader";
import { startPointerDrag } from "./drag";

interface DockPresentation {
  place: DockPlace | "sheet";
  style: CSSProperties;
  tabs: readonly NodeId[];
  hidden: boolean;
  zoomed: boolean;
  full: boolean;
  covered: boolean;
  floatRect?: { x: number; y: number };
}

function slotOrFloatPresentation(
  def: DockDefinition,
  docks: DocksLayout,
  inset: number,
  covered: boolean,
): DockPresentation {
  const id = def.id;
  if (docks.sheet) {
    const hidden = docks.sheet.id !== id;
    return {
      place: "sheet",
      style: hidden ? { display: "none" } : {},
      tabs: docks.sheet.panes,
      hidden,
      zoomed: false,
      full: false,
      covered,
    };
  }
  if (docks.floating?.panes.includes(id)) {
    const r = docks.floating.rect;
    const hidden = docks.floating.id !== id;
    return {
      place: "float",
      style: hidden
        ? { display: "none" }
        : { left: inset + r.x, top: inset + r.y, width: r.width, height: r.height },
      tabs: docks.floating.panes,
      hidden,
      zoomed: false,
      full: false,
      covered,
      floatRect: { x: r.x, y: r.y },
    };
  }
  const slot = docks.slots.find((sl) => sl.panes.includes(id));
  if (!slot) {
    return {
      place: def.at,
      style: { display: "none" },
      tabs: [id],
      hidden: true,
      zoomed: false,
      full: false,
      covered: false,
    };
  }
  return {
    place: slot.edge,
    style: {
      left: inset + slot.rect.x,
      top: inset + slot.rect.y,
      width: slot.rect.width,
      height: slot.rect.height,
      display: slot.active === id ? undefined : "none",
    },
    tabs: slot.panes,
    hidden: slot.active !== id,
    zoomed: false,
    full: false,
    covered,
  };
}

function presentationOf(
  def: DockDefinition,
  docks: DocksLayout,
  area: { width: number; height: number },
  inset: number,
  fullId: NodeId | undefined,
): DockPresentation {
  const id = def.id;
  if (fullId === id) {
    return {
      place: def.at,
      style: { position: "fixed", inset: 0 },
      tabs: [id],
      hidden: false,
      zoomed: true,
      full: true,
      covered: false,
    };
  }
  if (docks.zoomed === id) {
    return {
      place: def.at,
      style: { left: inset, top: inset, width: area.width, height: area.height },
      tabs: [id],
      hidden: false,
      zoomed: true,
      full: false,
      covered: false,
    };
  }
  if (docks.poppedOut.includes(id)) {
    return {
      place: "out",
      style: { display: "none" },
      tabs: [id],
      hidden: true,
      zoomed: false,
      full: false,
      covered: false,
    };
  }
  // A maximised layout pane sits inside `docks.middle` beside the docks, so it doesn't cover them (#125).
  // Only another maximised dock (which takes the whole workspace) or a full-screen pane covers this dock.
  const covered = (!!docks.zoomed && docks.zoomed !== id) || (!!fullId && fullId !== id);
  return slotOrFloatPresentation(def, docks, inset, covered);
}

function startFloatDrag(
  store: JaliStore,
  id: NodeId,
  origin: { x: number; y: number },
  e: PointerEvent<HTMLDivElement>,
): void {
  if (e.button !== 0) return;
  e.preventDefault();
  const startX = e.clientX;
  const startY = e.clientY;
  startPointerDrag(store, (ev) => {
    store.env.docks?.moveFloat(
      store,
      id,
      origin.x + (ev.clientX - startX),
      origin.y + (ev.clientY - startY),
    );
  });
}

function useReturnPopOut(store: JaliStore, id: NodeId, out: boolean, place: DockPlace | "sheet") {
  const wasPopped = useRef(false);
  useEffect(() => {
    if (out) wasPopped.current = true;
    else if (wasPopped.current && place === "out") {
      wasPopped.current = false;
      store.env.docks?.returnFromPopOut(store, id);
    }
  }, [out, place, store, id]);
}

const dockClass = (focused: boolean, zoomed: boolean, full: boolean) =>
  ["jali-pane", "jali-dock", focused && "is-focused", zoomed && "is-zoomed", full && "is-bare"]
    .filter(Boolean)
    .join(" ");

interface DockPaneProps {
  def: DockDefinition;
  node: PaneNode;
  pres: DockPresentation;
  chosen: DockEdge | "float";
  focused: boolean;
}

function useDockHostEl(
  hydrating: boolean,
  enter: { press: () => void; focus: () => void },
): HTMLDivElement | null {
  return useMemo(() => {
    if (hydrating || typeof document === "undefined") return null;
    const el = document.createElement("div");
    el.className = "jali-pane-content-inner";
    // Pop out moves this imperative element into its floating window without conflicting with React's DOM children.
    el.setAttribute("data-jali-host", "");
    el.addEventListener("pointerdown", enter.press, true);
    el.addEventListener("focusin", enter.focus, true);
    return el;
  }, [hydrating, enter]);
}

const mountHostRef = (hostEl: HTMLDivElement | null, out: boolean) =>
  hostEl && !out
    ? (el: HTMLDivElement | null) => {
        if (el && el.lastChild !== hostEl) el.append(hostEl);
      }
    : undefined;

function DockOutlet({
  store,
  hostEl,
  out,
  target,
  body,
}: {
  store: JaliStore;
  hostEl: HTMLDivElement | null;
  out: boolean;
  target: HTMLElement | null;
  body: ReturnType<typeof PaneBody>;
}) {
  const pop = partOf(store.env, "popOut");
  const inline = hostEl ? null : <div className="jali-pane-content-inner">{body}</div>;
  return (
    <>
      <div className="jali-pane-content" ref={mountHostRef(hostEl, out)}>
        {out ? (
          <div className="jali-popped-out" role="status">
            <span>{store.messages.pane.poppedOut}</span>
            <button type="button" className="jali-text-btn" onClick={() => pop?.close(store)}>
              {store.messages.pane.bringBack}
            </button>
          </div>
        ) : null}
        {target && inline ? createPortal(inline, target) : inline}
      </div>
      {hostEl ? createPortal(body, hostEl) : null}
    </>
  );
}

const dockPaused = (pres: DockPresentation, out: boolean) => !out && (pres.hidden || pres.covered);

const dockInert = (pres: DockPresentation, out: boolean) => pres.covered || (pres.hidden && !out);

const closeOnSheetEscape =
  (store: JaliStore, id: NodeId, place: DockPlace | "sheet") =>
  (e: { key: string; preventDefault: () => void }) => {
    if (e.key !== "Escape" || place !== "sheet") return;
    e.preventDefault();
    store.jali.docks.close(id);
  };

const DockPane = /* @__PURE__ */ memo(function DockPane({
  def,
  node,
  pres,
  chosen,
  focused,
}: DockPaneProps) {
  const store = useStore();
  const face = usePaneFace(node);
  const hydrating = useRef(!useHydrated()).current;
  const host = useMemo(() => hostFor(store, node.id), [store, node.id]);
  const headerSlot = useMemo(createHeaderSlot, []);
  const enter = useMemo(() => focusOnEnter(store, node.id), [store, node.id]);
  const hostEl = useDockHostEl(hydrating, enter);
  const { out, target } = usePoppedOut(store, node.id);
  useReturnPopOut(store, node.id, out, pres.place);
  const inertRef = useInert(dockInert(pres, out));

  const onDragStart = pres.floatRect
    ? (e: PointerEvent<HTMLDivElement>) => startFloatDrag(store, node.id, pres.floatRect!, e)
    : undefined;
  const body = (
    <PaneBody
      node={node}
      host={host}
      header={headerSlot}
      paused={dockPaused(pres, out)}
      focused={focused}
    />
  );

  return (
    <aside
      ref={inertRef}
      id={paneDomId(store.dom.id, node.id)}
      className={dockClass(focused, pres.zoomed, pres.full)}
      role="complementary"
      aria-label={face.title}
      tabIndex={-1}
      style={pres.style}
      data-pane={node.id}
      data-kind={node.ref.kind}
      data-dock={pres.place}
      data-focused={flag(focused)}
      data-zoomed={flag(pres.zoomed)}
      data-full-screen={flag(pres.full)}
      data-covered={flag(pres.covered)}
      data-unsaved={flag(!!face.unsaved)}
      data-activity={face.activity}
      onPointerDownCapture={enter.press}
      onFocusCapture={enter.focus}
      onKeyDown={closeOnSheetEscape(store, node.id, pres.place)}
    >
      <DockHeader
        node={node}
        def={def}
        place={pres.place}
        chosen={chosen}
        tabs={pres.tabs}
        zoomed={pres.zoomed}
        full={pres.full}
        headerSlot={headerSlot}
        onDragStart={onDragStart}
      />
      <DockOutlet store={store} hostEl={hostEl} out={out} target={target} body={body} />
    </aside>
  );
});

/** Renders all open edge, floating, and phone-sheet docks and their window splitters. */
function DocksLayer({ docks }: { docks: DocksLayout }) {
  const store = useStore();
  const engine = store.env.docks;
  const docksState = useUi((s) => s.docks);
  const view = useUi((s) => s.view);
  const area = useUi((s) => s.pageArea ?? s.area);
  const fullScreen = useUi((s) => s.fullScreen);
  if (!engine || !docksState) return null;

  const { inset } = store.env.spacing;
  const openDefs = engine.definitions.filter((def) => docksState.byId[def.id]?.open);
  if (!openDefs.length) return null;

  return (
    <>
      {docks.sheet ? (
        <div
          className="jali-dock-scrim"
          aria-hidden
          onClick={() => store.jali.docks.close(docks.sheet!.id)}
        />
      ) : null}
      {!docks.zoomed
        ? docks.dividers.map((div) => (
            <DockDivider key={`${div.edge}:${div.dockId}`} divider={div} inset={inset} />
          ))
        : null}
      {openDefs.map((def) => {
        const node = engine.pane(def.id)!;
        const pres = presentationOf(def, docks, area, inset, fullScreen);
        return (
          <DockPane
            key={def.id}
            def={def}
            node={node}
            pres={pres}
            chosen={docksState.byId[def.id]?.at ?? def.at}
            focused={view.focused === def.id}
          />
        );
      })}
    </>
  );
}

function pageContentStyle(
  docks: DocksLayout | undefined,
  inset: number,
  gap: number,
): CSSProperties | undefined {
  if (!docks || docks.sheet || !docks.slots.length) return undefined;
  const used = (edge: DockEdge) => {
    const sl = docks.slots.find((s) => s.edge === edge);
    return sl ? inset + sl.size + gap : 0;
  };
  return {
    left: used("left"),
    top: used("top"),
    right: used("right"),
    bottom: used("bottom"),
  };
}

function usePageArea(store: JaliStore) {
  const ref = useRef<HTMLDivElement>(null);
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { inset } = store.env.spacing;
    const measure = () => {
      const width = Math.max(0, Math.floor(el.clientWidth - inset * 2));
      const height = Math.max(0, Math.floor(el.clientHeight - inset * 2));
      // Leave `pageArea` unset in unmeasured environments (jsdom 0×0) so tests setting `area` keep working.
      if (width > 0 || height > 0 || store.get().pageArea) store.measurePage({ width, height });
    };
    measure();
    return observeResize(el, measure);
  }, [store]);
  return ref;
}

/** Wraps the whole page (curated page or free layout) so docks sit around Rail, Header, PageTabs and Panes. */
export function DockFrame({ children }: { children: ReactNode }) {
  const store = useStore();
  const m = useGeometry();
  const isPage = useUi((s) => !!s.page);
  const fullScreen = useUi((s) => s.fullScreen);
  const dockFull = useUi((s) => !!s.fullScreen && !!store.env.docks?.open(s, s.fullScreen));
  const frameRef = usePageArea(store);
  const covered = !!m.docks?.zoomed || dockFull;
  const contentRef = useInert(covered);
  const { inset, gap } = store.env.spacing;
  const style = isPage ? pageContentStyle(m.docks, inset, gap) : undefined;
  return (
    <div ref={frameRef} className="jali-dock-frame" data-full-screen={flag(!!fullScreen)}>
      <div
        ref={contentRef}
        className="jali-dock-content"
        style={style}
        data-covered={flag(covered)}
      >
        {children}
      </div>
      {m.docks ? <DocksLayer docks={m.docks} /> : null}
    </div>
  );
}
