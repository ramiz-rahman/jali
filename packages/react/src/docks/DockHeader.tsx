import { flushSync } from "react-dom";
import type { DockDefinition, DockEdge, DockPlace, NodeId, PaneNode } from "@jali/core";
import { useId, type KeyboardEvent, type PointerEvent } from "react";
import { Menu, menuAt, useMenu } from "../a11y/Menu";
import { titleId } from "../dom/ids";
import { flag } from "../dom/attrs";
import { partOf } from "../features/feature-parts";
import { useJaliIcons } from "../icons/context";
import { ICON } from "../icons/sized";
import { PaneIcon, PaneMarks, usePaneFace } from "../pane/face";
import { useHasHeaderControls, type HeaderSlot } from "../pane/header-slot";
import { useStore } from "../state/context";
import { useUi } from "../state/select";

interface TabsProps {
  panes: readonly NodeId[];
  active: NodeId;
}

function DockTabButton({ id, selected }: { id: NodeId; selected: boolean }) {
  const store = useStore();
  const title = useUi(() => store.model().title(id));
  const node = store.env.docks?.pane(id);
  return (
    <button
      type="button"
      role="tab"
      className="jali-dock-tab"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      // A tab short of room keeps its icon: its whole name stays its tooltip.
      title={title}
      onClick={() => store.env.docks?.activate(store, id)}
    >
      {node ? <PaneIcon node={node} at="tab" /> : null}
      <span>{title}</span>
    </button>
  );
}

function DockTabs({ panes, active }: TabsProps) {
  const store = useStore();
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const cur = panes.indexOf(active);
    if (cur < 0) return;
    const next =
      e.key === "ArrowRight"
        ? (cur + 1) % panes.length
        : e.key === "ArrowLeft"
          ? (cur - 1 + panes.length) % panes.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? panes.length - 1
              : -1;
    if (next < 0) return;
    e.preventDefault();
    // Roving arrows (DECISIONS, 8 Dec 2026): focus follows the selection onto the new tab. Each dock in the slot draws
    // its own strip and the one behind is display: none, so the tab that had focus is gone after the switch, and
    // activate's own focus move would land on the dock's frame, out of reach of the next arrow.
    const id = panes[next]!;
    const held = store.focusHeld();
    store.holdFocus(true);
    try {
      flushSync(() => void store.env.docks?.activate(store, id));
    } finally {
      store.holdFocus(held);
    }
    store.dom
      .pane(id)
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus({ preventScroll: true });
  };
  return (
    <div
      className="jali-dock-tabs"
      role="tablist"
      aria-label={store.messages.docks.tabs}
      onKeyDown={onKeyDown}
    >
      {panes.map((id) => (
        <DockTabButton key={id} id={id} selected={id === active} />
      ))}
    </div>
  );
}

/** Where the dock sits in the window's frame (a 16-unit box), filled in. Pop out is drawn apart. */
const PLACE_BLOCK: Record<Exclude<DockPlace, "out">, string> = {
  left: "M3 4h4v8H3z",
  right: "M9 4h4v8H9z",
  top: "M3 4h10v3H3z",
  bottom: "M3 9h10v3H3z",
  float: "M5 6h6v4H5z",
};

/**
 * A place as a small picture: the window's frame and where the dock sits in it, or for Pop out the frame left behind
 * and the way out. Drawn in `currentColor` on the menu icon's grid, so it reads with Jali's icons in either theme.
 */
function PlaceGlyph({
  place,
  size,
  className,
}: {
  place: DockPlace;
  size: number;
  className: string;
}) {
  return (
    <svg
      className={`jali-dock-glyph ${className}`}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {place === "out" ? (
        <path d="M7 2.5H3.5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V9M10 1.5h4.5V6m0-4.5L9 7" />
      ) : (
        <>
          <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
          <path d={PLACE_BLOCK[place]} fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}

/** A place on an edge, or one apart from the layout (floating, its own window): the menu's two groups. */
const detached = (p: DockPlace) => p === "float" || p === "out";
const isEdgePlace = (p: DockPlace): p is DockEdge => !detached(p);

interface PlaceMenuProps {
  id: NodeId;
  title: string;
  places: readonly DockPlace[];
  current: DockPlace;
  chosen: DockEdge | "float";
}

function PlaceMenuButton({ id, title, places, current, chosen }: PlaceMenuProps) {
  const store = useStore();
  const icon = useJaliIcons();
  const pop = partOf(store.env, "popOut");
  const menu = useMenu();
  const footId = useId();
  const available = places.filter((p) => p !== "out" || !!pop?.can());
  if (available.length <= 1) return null;
  const groups = [available.filter((p) => !detached(p)), available.filter(detached)].filter(
    (g) => g.length,
  );
  const engine = store.env.docks;
  const tight = new Set<DockPlace>(
    menu.at && engine
      ? available.filter((p) => isEdgePlace(p) && !engine.fits(store.get(), store.env, id, p))
      : [],
  );

  const choose = (place: DockPlace) => {
    menu.close(false);
    store.jali.docks.move(id, place);
  };

  const msg = store.messages.docks;
  return (
    <>
      <button
        type="button"
        className="jali-icon-btn jali-pane-action"
        data-action="menu"
        aria-label={msg.positionFor(title)}
        aria-haspopup="menu"
        aria-expanded={!!menu.at}
        title={msg.position}
        onClick={(e) => {
          if (menu.at) menu.close(true);
          else
            menu.open(
              menuAt(e.currentTarget, store.get().dir, { end: true, lift: true }),
              e.currentTarget,
            );
        }}
      >
        <PlaceGlyph place={current} {...ICON.header} />
      </button>
      {menu.at ? (
        <Menu
          className="jali-tab-menu jali-tab-actions-menu jali-dock-menu"
          at={menu.at}
          trigger={menu.trigger}
          aria-label={msg.position}
          onClose={menu.close}
          // It opens on the dock's chosen place, as a radio group does.
          initial={(items) => items.find((el) => el.getAttribute("aria-checked") === "true")}
        >
          {groups.map((group, g) => (
            <div key={g} role="group">
              {g ? <div role="separator" className="jali-menu-sep" /> : null}
              {group.map((place) => (
                <button
                  key={place}
                  type="button"
                  role="menuitemradio"
                  className="jali-tab-menu-item"
                  aria-checked={chosen === place}
                  data-menu-item={`dock.${place}`}
                  // The foot is the menu's note, not an item: arrow keys never reach it, so a tight edge says it.
                  aria-describedby={tight.has(place) ? footId : undefined}
                  tabIndex={-1}
                  onClick={() => choose(place)}
                >
                  <span className="jali-tab-menu-check" aria-hidden>
                    {chosen === place ? <icon.current {...ICON.menuMark} /> : null}
                  </span>
                  <PlaceGlyph place={place} {...ICON.menu} />
                  <span className="jali-tab-menu-title">{msg.place(place)}</span>
                  {tight.has(place) ? (
                    <span className="jali-tab-menu-mark">{msg.floats}</span>
                  ) : null}
                </button>
              ))}
            </div>
          ))}
          {tight.size ? (
            <p id={footId} className="jali-tab-menu-foot" aria-hidden>
              {msg.tightRoom}
            </p>
          ) : null}
        </Menu>
      ) : null}
    </>
  );
}

interface ActionsProps {
  id: NodeId;
  title: string;
  places: readonly DockPlace[];
  place: DockPlace | "sheet";
  chosen: DockEdge | "float";
  zoomed: boolean;
  full: boolean;
}

function ZoomButtons({
  id,
  title,
  zoomed,
  full,
}: {
  id: NodeId;
  title: string;
  zoomed: boolean;
  full: boolean;
}) {
  const store = useStore();
  const icon = useJaliIcons();
  const msg = store.messages.pane;
  return (
    <>
      <button
        type="button"
        className="jali-icon-btn jali-pane-action"
        data-action="zoom"
        aria-label={zoomed ? msg.restore(title) : msg.maximise(title)}
        aria-pressed={zoomed}
        title={zoomed ? msg.restoreTip : msg.maximiseTip}
        onClick={() => store.actions.toggleZoom(id)}
      >
        {zoomed ? (
          <icon.restore {...ICON.header} aria-hidden />
        ) : (
          <icon.maximise {...ICON.header} aria-hidden />
        )}
      </button>
      <button
        type="button"
        className="jali-icon-btn jali-pane-action"
        data-action="fullscreen"
        aria-label={full ? msg.exitFullScreen(title) : msg.fullScreen(title)}
        aria-pressed={full}
        title={full ? msg.exitFullScreenTip : msg.fullScreenTip}
        onClick={() => store.actions.toggleFullScreen(id)}
      >
        {full ? (
          <icon.exitFullScreen {...ICON.header} aria-hidden />
        ) : (
          <icon.fullScreen {...ICON.header} aria-hidden />
        )}
      </button>
    </>
  );
}

/** A dock's place on an edge or floating; null on a phone sheet or popped out, where it has no place to choose. */
const docked = (place: DockPlace | "sheet") =>
  place === "sheet" || place === "out" ? null : place;

function DockActions({ id, title, places, place, chosen, zoomed, full }: ActionsProps) {
  const store = useStore();
  const icon = useJaliIcons();
  const msg = store.messages.pane;
  const shown = docked(place);
  return (
    <div className="jali-pane-actions">
      {shown ? (
        <PlaceMenuButton id={id} title={title} places={places} current={shown} chosen={chosen} />
      ) : null}
      {shown ? <ZoomButtons id={id} title={title} zoomed={zoomed} full={full} /> : null}
      <button
        type="button"
        className="jali-icon-btn jali-pane-action"
        data-action="close"
        aria-label={msg.close(title)}
        title={msg.closeTip}
        onClick={() => store.jali.docks.close(id)}
      >
        <icon.close {...ICON.header} aria-hidden />
      </button>
    </div>
  );
}

/** Decoration only: a floating dock's grip (its whole header drags), and a phone sheet's handle. */
function HeaderMark({ place, draggable }: { place: DockPlace | "sheet"; draggable: boolean }) {
  const icon = useJaliIcons();
  if (draggable)
    return (
      <span className="jali-grip" aria-hidden>
        <icon.grip {...ICON.header} />
      </span>
    );
  return place === "sheet" ? <span className="jali-dock-handle" aria-hidden /> : null;
}

interface Props {
  node: PaneNode;
  def: DockDefinition;
  place: DockPlace | "sheet";
  chosen: DockEdge | "float";
  tabs: readonly NodeId[];
  zoomed: boolean;
  full: boolean;
  headerSlot: HeaderSlot;
  onDragStart?: ((e: PointerEvent<HTMLDivElement>) => void) | undefined;
}

/** Header for an edge, floating, or phone-sheet dock. */
export function DockHeader({
  node,
  def,
  place,
  chosen,
  tabs,
  zoomed,
  full,
  headerSlot,
  onDragStart,
}: Props) {
  const store = useStore();
  const face = usePaneFace(node);
  const tools = useHasHeaderControls(headerSlot);
  const canZoom = !!docked(place);

  return (
    <div
      className="jali-pane-header jali-dock-header"
      data-draggable={flag(!!onDragStart)}
      onPointerDown={(e) => {
        if (!onDragStart) return;
        if ((e.target as HTMLElement).closest("button, input, textarea, [role='tab']")) return;
        onDragStart(e);
      }}
      onDoubleClick={(e) => {
        if (!canZoom || (e.target as HTMLElement).closest("button, [role='tab']")) return;
        store.actions.toggleZoom(node.id);
      }}
    >
      <HeaderMark place={place} draggable={!!onDragStart} />
      {tabs.length > 1 ? (
        <DockTabs panes={tabs} active={node.id} />
      ) : (
        <div className="jali-pane-title" data-activity={face.activity}>
          <PaneIcon node={node} at="title" />
          <h2 id={titleId(store.dom.id, node.id)}>{face.title}</h2>
          <PaneMarks face={face} labelled />
        </div>
      )}
      {tools ? <div className="jali-pane-tools" ref={headerSlot.target} /> : null}
      <DockActions
        id={node.id}
        title={face.title}
        places={def.places}
        place={place}
        chosen={chosen}
        zoomed={zoomed}
        full={full}
      />
    </div>
  );
}
