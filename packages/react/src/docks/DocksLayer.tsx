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

function chromeHeightOf(contentEl: HTMLElement, layoutEl: HTMLElement): number {
  const c = contentEl.getBoundingClientRect();
  const l = layoutEl.getBoundingClientRect();
  return Math.max(0, Math.ceil(l.top - c.top)) + Math.max(0, Math.ceil(c.bottom - l.bottom));
}

function probeSideHeights(
  contentEl: HTMLElement,
  layoutEl: HTMLElement,
  probes: readonly { left: number; right: number }[],
): Record<string, number> | undefined {
  if (!probes.length) return undefined;
  const prevL = contentEl.style.left;
  const prevR = contentEl.style.right;
  const heights: Record<string, number> = {};
  for (const p of probes) {
    contentEl.style.left = `${p.left}px`;
    contentEl.style.right = `${p.right}px`;
    heights[`${p.left},${p.right}`] = chromeHeightOf(contentEl, layoutEl);
  }
  contentEl.style.left = prevL;
  contentEl.style.right = prevR;
  return heights;
}

function railFallback(contentEl: HTMLElement): number {
  const pageEl = contentEl.querySelector<HTMLElement>(".jali-page");
  if (!pageEl) return 0;
  let w = 0;
  for (const child of pageEl.children) {
    if (!child.classList.contains("jali-page-main"))
      w = Math.max(w, Math.ceil(child.getBoundingClientRect().width));
  }
  return w;
}

/** Measure a curated page's chrome on each side (RTL-aware) and `<Panes>` offset in `pageArea`. */
function measurePageChrome(frameEl: HTMLElement, contentEl: HTMLElement, inset: number) {
  const layoutEl = contentEl.querySelector<HTMLElement>(".jali-layout");
  if (!layoutEl) return undefined;
  const frameRect = frameEl.getBoundingClientRect();
  const contentRect = contentEl.getBoundingClientRect();
  const layoutRect = layoutEl.getBoundingClientRect();
  if (contentRect.width <= 0 && contentRect.height <= 0) return undefined;
  let left = Math.max(0, Math.ceil(layoutRect.left - contentRect.left));
  let right = Math.max(0, Math.ceil(contentRect.right - layoutRect.right));
  if (layoutRect.width === 0 && left === 0 && right === 0) {
    const w = railFallback(contentEl);
    if (getComputedStyle(contentEl).direction === "rtl") right = w;
    else left = w;
  }
  const top = Math.max(0, Math.ceil(layoutRect.top - contentRect.top));
  const bottom = Math.max(0, Math.ceil(contentRect.bottom - layoutRect.bottom));
  return {
    layoutEl,
    chrome: {
      left,
      right,
      top,
      bottom,
      offset: {
        x: Math.round(layoutRect.left - (frameRect.left + inset)),
        y: Math.round(layoutRect.top - (frameRect.top + inset)),
      },
    },
  };
}

/** Collect every element inside a curated page whose size can affect `pageArea` or `pageChrome`. */
function watchedElements(frameEl: HTMLElement, isPage: boolean): HTMLElement[] {
  if (!isPage) return [frameEl];
  const extras = frameEl.querySelectorAll<HTMLElement>(
    ":scope > .jali-dock-content, :scope > .jali-dock-content .jali-page > :not(.jali-page-main), :scope > .jali-dock-content .jali-page-main > *",
  );
  return [frameEl, ...extras];
}

function measureFrame(store: JaliStore, frameEl: HTMLElement, isPage: boolean) {
  // Skip unmeasured or hidden frames (jsdom 0×0, display:none); never overwrite a real size with 0×0.
  if (frameEl.clientWidth === 0 && frameEl.clientHeight === 0) return;
  const { inset } = store.env.spacing;
  const pageArea = {
    width: Math.max(0, Math.floor(frameEl.clientWidth - inset * 2)),
    height: Math.max(0, Math.floor(frameEl.clientHeight - inset * 2)),
  };
  const contentEl = frameEl.querySelector<HTMLElement>(":scope > .jali-dock-content");
  const measured = isPage && contentEl ? measurePageChrome(frameEl, contentEl, inset) : undefined;
  if (!measured || !contentEl) {
    store.measurePage(pageArea);
    return;
  }
  const probes =
    store.env.docks?.sideProbes(store.get(), store.env, pageArea, measured.chrome) ?? [];
  const sideHeights = probeSideHeights(contentEl, measured.layoutEl, probes);
  store.measurePage(pageArea, {
    ...measured.chrome,
    ...(sideHeights ? { sideHeights } : {}),
  });
}

function usePageArea(
  store: JaliStore,
  isPage: boolean,
  insetKey: string,
  pageItem: unknown,
  docksState: unknown,
) {
  const ref = useRef<HTMLDivElement>(null);
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => measureFrame(store, el, isPage);
    measure();
    const stops = watchedElements(el, isPage).map((target) => observeResize(target, measure));
    return () => stops.forEach((stop) => stop());
  }, [store, isPage]);
  // Before paint: re-measure chrome and probe side-dock candidate heights whenever insets, item, or docks change.
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (el && isPage) measureFrame(store, el, isPage);
  }, [store, isPage, insetKey, pageItem, docksState]);
  return ref;
}

/** Wraps the whole page (curated page or free layout) so docks sit around Rail, Header, PageTabs and Panes. */
export function DockFrame({ children }: { children: ReactNode }) {
  const store = useStore();
  const m = useGeometry();
  const isPage = useUi((s) => !!s.page);
  const pageItem = useUi((s) => s.page?.item);
  const docksState = useUi((s) => s.docks);
  const fullScreen = useUi((s) => s.fullScreen);
  const dockFull = useUi((s) => !!s.fullScreen && !!store.env.docks?.open(s, s.fullScreen));
  const contentInset = isPage ? m.docks?.contentInset : undefined;
  const insetKey = contentInset
    ? `${contentInset.left},${contentInset.top},${contentInset.right},${contentInset.bottom}`
    : "";
  const frameRef = usePageArea(store, isPage, insetKey, pageItem, docksState);
  const covered = !!m.docks?.zoomed || dockFull;
  const contentRef = useInert(covered);
  return (
    <div ref={frameRef} className="jali-dock-frame" data-full-screen={flag(!!fullScreen)}>
      <div
        ref={contentRef}
        className="jali-dock-content"
        style={contentInset}
        data-covered={flag(covered)}
      >
        {children}
      </div>
      {m.docks ? <DocksLayer docks={m.docks} /> : null}
    </div>
  );
}
