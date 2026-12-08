import type { DockDefinition, DockPlace, NodeId, PaneNode } from "@jali/core";
import type { KeyboardEvent, PointerEvent } from "react";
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
  return (
    <button
      type="button"
      role="tab"
      className="jali-dock-tab"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onClick={() => store.env.docks?.activate(store, id)}
    >
      {title}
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
    store.env.docks?.activate(store, panes[next]!);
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

interface PlaceMenuProps {
  id: NodeId;
  title: string;
  places: readonly DockPlace[];
  current: DockPlace | "sheet";
}

function PlaceMenuButton({ id, title, places, current }: PlaceMenuProps) {
  const store = useStore();
  const icon = useJaliIcons();
  const pop = partOf(store.env, "popOut");
  const menu = useMenu();
  const available = places.filter((p) => p !== "out" || !!pop?.can());
  if (available.length <= 1) return null;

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
        <icon.menu {...ICON.header} />
      </button>
      {menu.at ? (
        <Menu
          className="jali-tab-menu jali-tab-actions-menu"
          at={menu.at}
          trigger={menu.trigger}
          aria-label={msg.position}
          onClose={menu.close}
        >
          {available.map((place) => (
            <button
              key={place}
              type="button"
              role="menuitemradio"
              className="jali-tab-menu-item"
              aria-checked={current === place}
              data-menu-item={`dock.${place}`}
              tabIndex={-1}
              onClick={() => choose(place)}
            >
              <span className="jali-tab-menu-check" aria-hidden>
                {current === place ? <icon.current {...ICON.menuMark} /> : null}
              </span>
              <span className="jali-tab-menu-title">{msg.place(place)}</span>
            </button>
          ))}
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
        title={zoomed ? msg.restoreTip : msg.maximiseTip}
        onClick={() => store.actions.toggleZoom(id)}
      >
        {zoomed ? <icon.restore {...ICON.header} /> : <icon.maximise {...ICON.header} />}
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
        {full ? <icon.exitFullScreen {...ICON.header} /> : <icon.fullScreen {...ICON.header} />}
      </button>
    </>
  );
}

function DockActions({ id, title, places, place, zoomed, full }: ActionsProps) {
  const store = useStore();
  const icon = useJaliIcons();
  const msg = store.messages.pane;
  const canZoom = place !== "sheet" && place !== "out";
  return (
    <div className="jali-pane-actions">
      {canZoom ? <PlaceMenuButton id={id} title={title} places={places} current={place} /> : null}
      {canZoom ? <ZoomButtons id={id} title={title} zoomed={zoomed} full={full} /> : null}
      <button
        type="button"
        className="jali-icon-btn jali-pane-action"
        data-action="close"
        aria-label={msg.close(title)}
        title={msg.closeTip}
        onClick={() => store.jali.docks.close(id)}
      >
        <icon.close {...ICON.header} />
      </button>
    </div>
  );
}

interface Props {
  node: PaneNode;
  def: DockDefinition;
  place: DockPlace | "sheet";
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
  tabs,
  zoomed,
  full,
  headerSlot,
  onDragStart,
}: Props) {
  const store = useStore();
  const face = usePaneFace(node);
  const tools = useHasHeaderControls(headerSlot);
  const canZoom = place !== "sheet" && place !== "out";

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
        zoomed={zoomed}
        full={full}
      />
    </div>
  );
}
