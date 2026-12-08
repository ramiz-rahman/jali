import {
  hostFor,
  paneDomId,
  type DockDefinition,
  type DockPlace,
  type DocksLayout,
  type JaliStore,
  type NodeId,
  type PaneNode,
} from "@jali/core/adapter";
import { memo, useEffect, useMemo, useRef, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { flag } from "../dom/attrs";
import { partOf } from "../features/feature-parts";
import { PaneBody } from "../pane/PaneBody";
import { focusOnEnter } from "../pane/content";
import { usePaneFace } from "../pane/face";
import { createHeaderSlot } from "../pane/header-slot";
import { useInert } from "../pane/inert";
import { usePoppedOut } from "../pane/popped";
import { useStore } from "../state/context";
import { useUi } from "../state/select";
import { DockDivider } from "./DockDivider";
import { DockHeader } from "./DockHeader";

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
    return {
      place: "sheet",
      style: {},
      tabs: docks.sheet.panes,
      hidden: docks.sheet.id !== id,
      zoomed: false,
      full: false,
      covered,
    };
  }
  if (docks.floating?.id === id) {
    const r = docks.floating.rect;
    return {
      place: "float",
      style: { left: inset + r.x, top: inset + r.y, width: r.width, height: r.height },
      tabs: [id],
      hidden: false,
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
  zoomedId: NodeId | undefined,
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
  return slotOrFloatPresentation(def, docks, inset, !!zoomedId && zoomedId !== id);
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
  const move = (ev: globalThis.PointerEvent) => {
    store.env.docks?.moveFloat(
      store,
      id,
      origin.x + (ev.clientX - startX),
      origin.y + (ev.clientY - startY),
    );
  };
  const stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
    off();
  };
  const off = store.gesture(stop);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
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
  focused: boolean;
}

const DockPane = /* @__PURE__ */ memo(function DockPane({
  def,
  node,
  pres,
  focused,
}: DockPaneProps) {
  const store = useStore();
  const face = usePaneFace(node);
  const host = useMemo(() => hostFor(store, node.id), [store, node.id]);
  const headerSlot = useMemo(createHeaderSlot, []);
  const enter = useMemo(() => focusOnEnter(store, node.id), [store, node.id]);
  const { out, target } = usePoppedOut(store, node.id);
  const pop = partOf(store.env, "popOut");
  useReturnPopOut(store, node.id, out, pres.place);
  const inertRef = useInert(pres.covered || (pres.hidden && !out));

  const onDragStart = pres.floatRect
    ? (e: PointerEvent<HTMLDivElement>) => startFloatDrag(store, node.id, pres.floatRect!, e)
    : undefined;
  const paused = !out && (pres.hidden || pres.covered);
  const body = (
    <div className="jali-pane-content-inner" data-jali-host="">
      <PaneBody node={node} host={host} header={headerSlot} paused={paused} focused={focused} />
    </div>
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
      onKeyDown={(e) => {
        if (e.key === "Escape" && pres.place === "sheet") {
          e.preventDefault();
          store.jali.docks.close(node.id);
        }
      }}
    >
      <DockHeader
        node={node}
        def={def}
        place={pres.place}
        tabs={pres.tabs}
        zoomed={pres.zoomed}
        full={pres.full}
        headerSlot={headerSlot}
        onDragStart={onDragStart}
      />
      <div className="jali-pane-content">
        {out ? (
          <div className="jali-popped-out" role="status">
            <span>{store.messages.pane.poppedOut}</span>
            <button type="button" className="jali-text-btn" onClick={() => pop?.close(store)}>
              {store.messages.pane.bringBack}
            </button>
          </div>
        ) : null}
        {target ? createPortal(body, target) : body}
      </div>
    </aside>
  );
});

/** Renders all open edge, floating, and phone-sheet docks and their window splitters. */
export function DocksLayer({ docks }: { docks: DocksLayout }) {
  const store = useStore();
  const engine = store.env.docks;
  const docksState = useUi((s) => s.docks);
  const view = useUi((s) => s.view);
  const area = useUi((s) => s.area);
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
        const pres = presentationOf(def, docks, area, inset, view.zoomed, fullScreen);
        return (
          <DockPane
            key={def.id}
            def={def}
            node={node}
            pres={pres}
            focused={view.focused === def.id}
          />
        );
      })}
    </>
  );
}
