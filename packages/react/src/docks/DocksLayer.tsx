import {
  activeElementOf,
  containsNode,
  devMessage,
  hostFor,
  paneDomId,
  type DockDefinition,
  type DockEdge,
  type DockHold,
  type DockPlace,
  type DocksLayout,
  type JaliStore,
  type NodeId,
  type PaneNode,
} from "@jali/core/adapter";
import {
  memo,
  useState,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { paneHydration, useHydrated } from "../state/ssr";
import { cx, flag, listen } from "../dom/attrs";
import { partOf } from "../features/feature-parts";
import { PaneBody } from "../pane/PaneBody";
import { createHostEl, focusOnEnter } from "../pane/content";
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
  chosen: DockDefinition["at"],
  docks: DocksLayout,
  area: { width: number; height: number },
  inset: number,
  fullId: NodeId | undefined,
): DockPresentation {
  const id = def.id;
  if (fullId === id) {
    // Maximised or full screen, a dock is still where the person put it: its data-dock and its position menu's
    // checked place say so, not the place the app declared.
    return {
      place: chosen,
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
      place: chosen,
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

const dockClass = (focused: boolean, zoomed: boolean, full: boolean) =>
  cx("jali-pane", "jali-dock", focused && "is-focused", zoomed && "is-zoomed", full && "is-bare");

interface DockPaneProps {
  def: DockDefinition;
  node: PaneNode;
  pres: DockPresentation;
  chosen: DockEdge | "float";
  focused: boolean;
}

function useDockHostEl(hydrating: boolean, store: JaliStore, id: NodeId): HTMLDivElement | null {
  return useMemo(
    () => (hydrating || typeof document === "undefined" ? null : createHostEl(store, id)),
    [hydrating, store, id],
  );
}

const mountHostRef = (hostEl: HTMLDivElement | null, out: boolean) =>
  hostEl && !out
    ? (el: HTMLDivElement | null) => {
        if (el && el.lastChild !== hostEl) el.append(hostEl);
      }
    : undefined;

function DockOutlet({
  id,
  store,
  hostEl,
  out,
  target,
  body,
}: {
  store: JaliStore;
  id: NodeId;
  hostEl: HTMLDivElement | null;
  out: boolean;
  target: HTMLElement | null;
  body: ReturnType<typeof PaneBody>;
}) {
  const pop = partOf(store.env, "popOut");
  const inline = hostEl ? null : <div className="jali-pane-content-inner">{body}</div>;
  // A dock popped out while closed had no content for the window to take: its host goes there once it renders, and
  // comes home with the rest when the window closes (mountHostRef).
  useIsomorphicLayoutEffect(() => {
    if (out && target && hostEl && hostEl.parentNode !== target) target.append(hostEl);
  }, [out, target, hostEl]);
  return (
    <>
      <div className="jali-pane-content" ref={mountHostRef(hostEl, out)}>
        {out ? (
          <div className="jali-popped-out" role="status">
            <span>{store.messages.pane.poppedOut}</span>
            <button type="button" className="jali-text-btn" onClick={() => pop?.close(store, id)}>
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

// The content has Escape first: a field or popup that took it (preventDefault), or an IME composition it ends,
// leaves the sheet open, as Jali's own keys do (commands/keyboard.ts).
const plainEscape = (e: KeyboardEvent<HTMLElement>) =>
  e.key === "Escape" &&
  !e.defaultPrevented &&
  !e.nativeEvent.isComposing &&
  e.keyCode !== 229 &&
  !(e.shiftKey || e.metaKey || e.ctrlKey || e.altKey);

function wrapSheetFocus(e: KeyboardEvent<HTMLElement>) {
  const root = e.currentTarget;
  const stops = Array.from(
    root.querySelectorAll<HTMLElement>(
      "button,input,textarea,a[href],select,[tabindex],[contenteditable]",
    ),
  ).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.matches(":disabled") &&
      !el.closest("[inert]") &&
      el.getClientRects().length,
  );
  const edge = e.shiftKey ? stops[0] : stops.at(-1);
  if (e.target === root || !edge || e.target === edge) {
    e.preventDefault();
    ((e.shiftKey ? stops.at(-1) : stops[0]) ?? root).focus();
  }
}

const closeOnSheetEscape =
  (store: JaliStore, id: NodeId, place: DockPlace | "sheet") => (e: KeyboardEvent<HTMLElement>) => {
    if (place !== "sheet" || e.defaultPrevented) return;
    if (e.key === "Tab") return wrapSheetFocus(e);
    if (!plainEscape(e)) return;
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
  const hostEl = useDockHostEl(hydrating, store, node.id);
  const { out, target } = usePoppedOut(store, node.id);

  // Custom window adapters can close independently of the built-in session.
  useEffect(() => {
    if (pres.place === "out" && !out) store.env.docks?.returnFromPopOut(store, node.id);
  }, [store, node.id, pres.place, out]);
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
    <div
      ref={(el) => {
        inertRef(el);
        if (el && !el.style.length)
          for (const [key, value] of Object.entries(pres.style))
            if (value != null)
              el.style.setProperty(key, typeof value === "number" ? `${value}px` : value);
      }}
      id={paneDomId(store.dom.id, node.id)}
      className={dockClass(focused, pres.zoomed, pres.full)}
      // A `div`, not an `aside`: an `aside` may not be a dialog, and a new element would lose the content's state.
      role={pres.place === "sheet" ? "dialog" : "complementary"}
      aria-modal={pres.place === "sheet" || undefined}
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
      <DockOutlet
        id={node.id}
        store={store}
        hostEl={hostEl}
        out={out}
        target={target}
        body={body}
      />
    </div>
  );
});

/** Renders all open edge, floating, and phone-sheet docks and their window splitters. */
function DocksLayer({ docks }: { docks: DocksLayout }) {
  const store = useStore();
  const engine = store.env.docks;
  const docksState = useUi((s) => s.docks);
  const view = useUi((s) => s.view);
  const area = useUi((s) => s.pageArea ?? s.area, undefined, "live");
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
        const chosen = docksState.byId[def.id]?.at ?? def.at;
        const pres = presentationOf(def, chosen, docks, area, inset, fullScreen);
        return (
          <DockPane
            key={def.id}
            def={def}
            node={node}
            pres={pres}
            chosen={chosen}
            focused={view.focused === def.id}
          />
        );
      })}
    </>
  );
}

interface ChromeCache {
  item: unknown;
  railW: number;
  dir: string;
  heights: Map<number, number>;
  /** Whether J107 has already been logged for this DockFrame. */
  warned: boolean;
  warnId: ReturnType<typeof setTimeout> | 0;
  /** Last live content width and chrome height measured by `measureFrame`, to detect real changes during `skipRo`. */
  lastW: number;
  lastH: number;
  /** Set when the layout effect just measured this commit, so the same-frame ResizeObserver skips no-op echoes. */
  skipRo: boolean;
  /** The room docks take on screen (their slots' sizes), which way it last changed (1 more, -1 less), and a count of
   *  those changes. */
  room: number;
  moved: -1 | 0 | 1;
  moves: number;
  /** Times the header shrank after distinct moves that gave it room. Count each move at most once. */
  echoes: number[];
  echoed: number;
}

/** A single quick reversal can be a CSS transition. Require repeated feedback before limiting the dock. */
const ECHO_LIMIT = 3;
const ECHO_SPAN = 8000;
/** J107 waits this long, so a hold the page's own next change lets go of says nothing. */
const WARN_AFTER = 500;

/** The chrome's height in whole pixels: the content box's height less the panes' element's, as the browser rounds
 *  both, so core's pane area from it is the element's own to the pixel. */
function chromeHeightOf(contentEl: HTMLElement, layoutEl: HTMLElement): number {
  return Math.max(0, contentEl.clientHeight - layoutEl.clientHeight);
}

/** Split `whole` px of chrome into its two sides, `first` read from the element's edges, so the two add up. */
const splitChrome = (first: number, whole: number) => {
  const a = Math.max(0, Math.min(Math.ceil(first), whole));
  return [a, whole - a] as const;
};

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
  let [left, right] = splitChrome(
    layoutRect.left - contentRect.left,
    Math.max(0, contentEl.clientWidth - layoutEl.clientWidth),
  );
  if (layoutRect.width === 0 && left === 0 && right === 0) {
    const w = railFallback(contentEl);
    if (getComputedStyle(contentEl).direction === "rtl") right = w;
    else left = w;
  }
  const [top, bottom] = splitChrome(
    layoutRect.top - contentRect.top,
    chromeHeightOf(contentEl, layoutEl),
  );
  return {
    layoutEl,
    contentW: Math.round(contentRect.width),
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

declare const process: { env: { NODE_ENV?: string } };

function warnScriptHeader(cache: ChromeCache, w: number, from: number, to: number): void {
  if (cache.warned) return;
  cache.warned = true;
  try {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        devMessage(
          "J107",
          `Header chrome went from ${from}px to ${to}px at ${w}px wide right after docks gave it room, as a Header sized in script does; docks keep the roomier arrangement until the page changes. Let a curated page's Header height follow from CSS at a given width`,
        ),
      );
    }
  } catch {
    /* no `process`: production */
  }
}

/** Without `docks.css` the frame takes no height, and the panes collapse with nothing to say why. */
function warnNoStyles(frameEl: HTMLElement): void {
  try {
    if (
      process.env.NODE_ENV !== "production" &&
      frameEl.clientWidth > 0 &&
      getComputedStyle(frameEl).position === "static"
    )
      console.warn(
        devMessage(
          "J108",
          'docks have no styles, so the panes collapse. Add import "jali-layout/docks.css" beside "jali-layout/styles.css"',
        ),
        frameEl,
      );
  } catch {
    /* no `process`: production */
  }
}

/**
 * Sync the per-width chrome height cache: clear it on an item, rail or direction change, or when the live height at
 * a known width changed. Returns that change in px (0: none), or `null` for a new context.
 */
function syncCache(
  cache: ChromeCache,
  item: unknown,
  railW: number,
  dir: string,
  curW: number,
  curH: number,
): number | null {
  const sameContext = cache.item === item && cache.railW === railW && cache.dir === dir;
  const prevH = cache.heights.get(curW);
  const change = sameContext && prevH !== undefined ? curH - prevH : 0;
  if (!sameContext || change) cache.heights.clear();
  if (!sameContext) {
    cache.item = item;
    cache.railW = railW;
    cache.dir = dir;
    cache.moved = 0;
    cache.echoes = [];
  }
  cache.heights.set(curW, curH);
  return sameContext ? change : null;
}

/** The room docks take on screen: the sum of their slots' sizes (a floating dock takes none). */
const roomTaken = (docks: DocksLayout) => docks.slots.reduce((sum, sl) => sum + sl.size, 0);

/** Hold every open edge dock at most where it is now: its slot's size, or 0 while it floats for lack of room. */
function holdNow(store: JaliStore): DockHold | undefined {
  const s = store.get();
  const engine = store.env.docks;
  if (!engine || !s.docks) return undefined;
  const shown = engine.resolve(s, store.env);
  const cap: Partial<Record<DockEdge, number>> = {};
  for (const [id, rec] of Object.entries(s.docks.byId)) {
    if (!rec.open || rec.poppedOut || rec.at === "float") continue;
    cap[rec.at] = shown.slots.find((sl) => sl.edge === rec.at && sl.panes.includes(id))?.size ?? 0;
  }
  return { docks: s.docks, layout: s.layout, cap };
}

/** The hold the store already has, while the docks state and layout it was taken with are current. */
function keptHold(s: ReturnType<JaliStore["get"]>): DockHold | undefined {
  const hold = s.pageChrome?.hold;
  return hold && hold.docks === s.docks && hold.layout === s.layout ? hold : undefined;
}

function repeatedEcho(cache: ChromeCache): boolean {
  if (cache.echoed === cache.moves) return false;
  cache.echoed = cache.moves;
  const now = typeof performance === "undefined" ? Date.now() : performance.now();
  cache.echoes = [...cache.echoes.filter((t) => now - t < ECHO_SPAN), now];
  return cache.echoes.length >= ECHO_LIMIT;
}

/** Hold docks where they are, and name the Header in J107 if the hold is still there `WARN_AFTER` ms on. */
function placeHold(
  store: JaliStore,
  cache: ChromeCache,
  at: { w: number; h: number; change: number },
): DockHold | undefined {
  const hold = holdNow(store);
  if (!hold || cache.warned || typeof setTimeout === "undefined") return hold;
  clearTimeout(cache.warnId);
  cache.warnId = setTimeout(() => {
    if (keptHold(store.get()) === hold) warnScriptHeader(cache, at.w, at.h - at.change, at.h);
  }, WARN_AFTER);
  return hold;
}

/** Keep a hold until the page changes. A ResizeObserver can repeatedly shrink the header when a dock
 *  gives it room and enlarge it when the dock returns. The same feedback can come from a debounced script.
 *  A single reversal, even in the very next frame, also happens during ordinary CSS transitions. */
function holdFor(
  store: JaliStore,
  cache: ChromeCache,
  pageArea: { width: number; height: number },
  change: number | null,
  at: { w: number; h: number },
): DockHold | undefined {
  const s = store.get();
  if (change === null || !samePageArea(s, pageArea)) return undefined;
  const held = keptHold(s);
  return change === 0 ? held : holdAfterChange(store, cache, held, { ...at, change });
}

/** The frame is the size the store last measured. */
const samePageArea = (
  s: ReturnType<JaliStore["get"]>,
  pageArea: { width: number; height: number },
) => s.pageArea?.width === pageArea.width && s.pageArea.height === pageArea.height;

/** The Header's height changed by `at.change`: hold if it got shorter just after docks gave it room, else let go. */
function holdAfterChange(
  store: JaliStore,
  cache: ChromeCache,
  held: DockHold | undefined,
  at: { w: number; h: number; change: number },
): DockHold | undefined {
  const gaveRoom = at.change < 0 && cache.moved < 0;
  if (gaveRoom && repeatedEcho(cache)) return placeHold(store, cache, at);
  if (held) cache.echoes = [];
  return undefined;
}

/** Probe only uncached content widths, containing `.jali-layout` so panes aren't laid out during probes. */
function runCachedProbes(
  store: JaliStore,
  contentEl: HTMLElement,
  layoutEl: HTMLElement,
  frameW: number,
  pageArea: { width: number; height: number },
  chrome: { left: number; right: number },
  cache: ChromeCache,
  hold: DockHold | undefined,
): Readonly<Record<number, number>> | undefined {
  const docks = store.env.docks;
  if (!docks) return undefined;
  let touched = false;
  let prevL = "";
  let prevR = "";
  let prevContain = "";
  const probe = (w: number): number => {
    const hit = cache.heights.get(w);
    if (hit !== undefined) return hit;
    if (!touched) {
      touched = true;
      prevL = contentEl.style.left;
      prevR = contentEl.style.right;
      prevContain = layoutEl.style.contain;
      layoutEl.style.contain = "strict";
    }
    contentEl.style.left = "0px";
    contentEl.style.right = `${Math.max(0, frameW - w)}px`;
    const h = chromeHeightOf(contentEl, layoutEl);
    cache.heights.set(w, h);
    return h;
  };
  const result = docks.probeSideHeights(
    store.get(),
    store.env,
    pageArea,
    chrome,
    probe,
    cache.heights,
    hold?.cap,
  );
  if (touched) {
    contentEl.style.left = prevL;
    contentEl.style.right = prevR;
    layoutEl.style.contain = prevContain;
  }
  return result;
}

/** Collect every element inside a curated page whose size can affect `pageArea` or `pageChrome`. */
function watchedElements(frameEl: HTMLElement, isPage: boolean): HTMLElement[] {
  if (!isPage) return [frameEl];
  const extras = frameEl.querySelectorAll<HTMLElement>(
    ":scope > .jali-dock-content, :scope > .jali-dock-content .jali-page > :not(.jali-page-main), :scope > .jali-dock-content .jali-page-main > *",
  );
  return [frameEl, ...extras];
}

/** One ResizeObserver for all watched elements so every resize in a frame triggers at most one callback. */
function observeAll(
  targets: readonly HTMLElement[],
  onResize: (entries?: ResizeObserverEntry[]) => void,
) {
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver((entries) => onResize(entries));
    for (const t of targets) ro.observe(t);
    return () => ro.disconnect();
  }
  if (typeof window === "undefined") return () => {};
  return listen(window, "resize", () => onResize());
}

function measureFrame(store: JaliStore, frameEl: HTMLElement, isPage: boolean, cache: ChromeCache) {
  // Skip unmeasured or hidden frames (jsdom 0×0, display:none); never overwrite a real size with 0×0.
  const frameW = frameEl.clientWidth;
  const frameH = frameEl.clientHeight;
  if (frameW === 0 && frameH === 0) return;
  const { inset } = store.env.spacing;
  const pageArea = {
    width: Math.max(0, Math.floor(frameW - inset * 2)),
    height: Math.max(0, Math.floor(frameH - inset * 2)),
  };
  const contentEl = frameEl.querySelector<HTMLElement>(":scope > .jali-dock-content");
  const measured = isPage && contentEl ? measurePageChrome(frameEl, contentEl, inset) : undefined;
  if (!measured || !contentEl) store.measurePage(pageArea);
  else measureChrome(store, contentEl, measured, frameW, pageArea, cache);
}

/** A curated page's measure: its chrome now, the chrome at each width side docks would leave, and any hold. */
function measureChrome(
  store: JaliStore,
  contentEl: HTMLElement,
  measured: NonNullable<ReturnType<typeof measurePageChrome>>,
  frameW: number,
  pageArea: { width: number; height: number },
  cache: ChromeCache,
) {
  const s = store.get();
  const c = measured.chrome;
  const curH = c.top + c.bottom;
  cache.lastW = measured.contentW;
  cache.lastH = curH;
  const change = syncCache(cache, s.page?.item, c.left + c.right, s.dir, measured.contentW, curH);
  const hold = holdFor(store, cache, pageArea, change, { w: measured.contentW, h: curH });
  const sideHeights = runCachedProbes(
    store,
    contentEl,
    measured.layoutEl,
    frameW,
    pageArea,
    c,
    cache,
    hold,
  );
  store.measurePage(pageArea, {
    ...c,
    width: measured.contentW,
    ...(sideHeights ? { sideHeights } : {}),
    ...(hold ? { hold } : {}),
  });
}

/** True when the page's content width and chrome height still match the commit `measureFrame` just read. */
function matchesLastMeasure(frameEl: HTMLElement, cache: ChromeCache): boolean {
  const contentEl = frameEl.querySelector<HTMLElement>(":scope > .jali-dock-content");
  const layoutEl = contentEl?.querySelector<HTMLElement>(".jali-layout");
  if (!contentEl || !layoutEl) return false;
  return (
    Math.round(contentEl.getBoundingClientRect().width) === cache.lastW &&
    chromeHeightOf(contentEl, layoutEl) === cache.lastH
  );
}

/** Track which dock moves give the header more room. */
function noteMove(store: JaliStore, cache: ChromeCache): void {
  const engine = store.env.docks;
  if (!engine) return;
  const room = roomTaken(engine.resolve(store.get(), store.env));
  if (room === cache.room) return;
  cache.moved = room > cache.room ? 1 : -1;
  cache.moves += 1;
  cache.room = room;
}

function usePageArea(
  store: JaliStore,
  isPage: boolean,
  insetKey: string,
  pageItem: unknown,
  docksState: unknown,
) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(useHydrated());
  useIsomorphicLayoutEffect(() => {
    if (!ready) return paneHydration(store).whenSettled(() => setReady(true));
  }, [ready, store]);
  const cacheRef = useRef<ChromeCache>({
    item: undefined,
    railW: -1,
    dir: "",
    heights: new Map(),
    warned: false,
    warnId: 0,
    lastW: -1,
    lastH: -1,
    skipRo: false,
    room: 0,
    moved: 0,
    moves: 0,
    echoes: [],
    echoed: 0,
  });
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    const cache = cacheRef.current;
    let raf = 0;
    const measure = () => {
      raf = 0;
      measureFrame(store, el, isPage, cache);
    };
    measure();
    warnNoStyles(el);
    const stop = observeAll(watchedElements(el, isPage), (entries) => {
      // If the layout effect just measured this commit and neither the frame nor the chrome actually changed, skip the echo.
      if (cache.skipRo) {
        cache.skipRo = false;
        if (entries?.every((e) => e.target !== el) && (!isPage || matchesLastMeasure(el, cache)))
          return;
      }
      // Defer out of the ResizeObserver delivery so React's useSyncExternalStore commit never resizes observed
      // elements mid-delivery (#213).
      if (raf) return;
      if (typeof requestAnimationFrame === "function") raf = requestAnimationFrame(measure);
      else measure();
    });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      stop();
      if (cache.warnId) clearTimeout(cache.warnId);
    };
  }, [store, isPage, ready]);
  // Before paint: re-measure chrome and lazily probe any uncached side-dock widths on inset, item, or dock change.
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (!el || !isPage || !ready) return;
    const cache = cacheRef.current;
    measureFrame(store, el, isPage, cache);
    // After measuring: the arrangement this commit paints, not the guess it rendered with before the probes.
    noteMove(store, cache);
    cache.skipRo = true;
    const id =
      typeof requestAnimationFrame === "undefined"
        ? 0
        : requestAnimationFrame(() => {
            cache.skipRo = false;
          });
    return () => {
      if (id) cancelAnimationFrame(id);
    };
  }, [store, isPage, insetKey, pageItem, docksState, ready]);
  return ref;
}

function enterSheet(store: JaliStore, id: NodeId) {
  const sheet = store.dom.pane(id);
  if (sheet && !containsNode(sheet, activeElementOf(sheet))) sheet.focus({ preventScroll: true });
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
  const contentRef = useRef<HTMLDivElement>(null);
  const sheet = m.docks?.sheet?.id;
  useIsomorphicLayoutEffect(() => {
    const content = contentRef.current!;
    if (sheet) enterSheet(store, sheet);
    content.inert = covered || !!sheet;
  }, [store, sheet, covered]);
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
