import { can, startPaneDrag } from "@jali/core/adapter";
import { panelId, tabId, titleId } from "../dom/ids";
import type { Direction, NodeId, PaneNode } from "@jali/core";
import { useRef, type KeyboardEvent } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useJaliIcons } from "../icons/context";
import type { JaliStore, Tab, TabDrop } from "@jali/core/adapter";
import { useStore } from "../state/context";
import { useCan } from "../state/select";
import { Activity, activityLabel } from "../pane/Activity";
import { PaneIcon, usePaneFace, type PaneFace } from "../pane/face";
import { partOf } from "../features/feature-parts";
import type { PaneMenuAt } from "../pane/PaneMenu";
import { UnsavedMark } from "../pane/Unsaved";
import { ICON } from "../icons/sized";
import { isMenuKey, menuAt } from "../a11y/Menu";
import { flag } from "../dom/attrs";

/** What a tab needs from its strip: where it is, and what the strip decides for all its tabs. */
export interface TabItemProps {
  tab: Tab;
  /** The group the tab is in, which a click or Enter shows it in. */
  group: NodeId;
  /** The tab shown in its group. */
  active: boolean;
  /** The frame showing the group: the shown tab's title labels its region. */
  owner: NodeId;
  /** Its rename field has taken its place. */
  renaming: boolean;
  /** A tab dragged over the strip would go before or after this one. */
  drop: TabDrop["side"] | undefined;
  dir: Direction;
  /** Scrolls the strip to show the tab (the shown one on mount, any one on focus). */
  reveal: (el: HTMLDivElement | null) => void;
  /** Opens the tab's menu at a point. */
  onMenu: (at: PaneMenuAt) => void;
  /** Its size may have changed (its title, marks or unsaved mark did): the strip measures again. */
  onLaidOut: () => void;
}

/**
 * The tab's pane's face (its title, data-* attributes, unsaved mark and what it is doing). The strip measures again
 * when what changes the tab's size changes, not on every render; on mount the strip measures.
 */
function useTabFace(t: PaneNode, onLaidOut: () => void): PaneFace {
  const face = usePaneFace(t);
  const dirty = !!face.unsaved;
  const mounted = useRef(false);
  useIsomorphicLayoutEffect(() => {
    if (mounted.current) onLaidOut();
    mounted.current = true;
    // Reports when what the tab shows changes; the parent's callback is read as it is then.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [face.title, face.short, face.attributes, dirty]);
  return face;
}

/** Delete or Backspace on its own, without a modifier. */
const isCloseKey = (e: KeyboardEvent) =>
  (e.key === "Delete" || e.key === "Backspace") &&
  !(e.metaKey || e.ctrlKey || e.altKey || e.shiftKey);

/** A tab's keys: Enter or Space shows it, Shift+F10 or the menu key opens its menu, Delete or Backspace closes it. */
function onTabKey(
  e: KeyboardEvent<HTMLDivElement>,
  store: JaliStore,
  at: { group: NodeId; id: NodeId; dir: Direction; onMenu: (at: PaneMenuAt) => void },
) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    store.actions.setActiveTab(at.group, at.id);
  } else if (isMenuKey(e)) {
    // The tab's menu from the keyboard: under the tab, at its start.
    e.preventDefault();
    at.onMenu({ pane: at.id, ...menuAt(e.currentTarget, at.dir) });
  } else if (isCloseKey(e)) {
    e.preventDefault();
    store.actions.close(at.id);
  }
}

const tabClass = (active: boolean, tucked: boolean, folded: boolean) =>
  `jali-tab${active ? " is-active" : ""}${tucked ? " is-tucked" : ""}${folded ? " is-folded" : ""}`;

/** What the tab says beyond its name: what its pane is doing, pinned, unsaved, and folded or tucked away. */
function tabDescription(
  store: JaliStore,
  s: {
    active: boolean;
    activity: PaneFace["activity"];
    pinned: boolean;
    dirty: boolean;
    tucked: boolean;
    folded: boolean;
  },
  putBackKeys: string,
) {
  const words = store.messages;
  const tw = words.tabs;
  // A tab behind says what its pane is doing ("Working"), as its dot shows; the shown tab's pane says it itself.
  const busy = s.active ? undefined : activityLabel(words.pane, s.activity);
  const place = tw.description(
    s.folded ? "folded" : s.tucked ? "tucked" : undefined,
    s.tucked ? putBackKeys : "",
  );
  return [busy, s.pinned && tw.pinned, s.dirty && words.pane.unsaved, place]
    .filter(Boolean)
    .join(". ");
}

/** The tab's tooltip: its title, on a folded tab that it is folded, and on an error what is wrong (no dot says it). */
function tabTip(store: JaliStore, title: string, folded: boolean, activity: PaneFace["activity"]) {
  const tip = folded ? store.messages.tabs.foldedTitle(title) : title;
  return activity === "error" ? `${tip}. ${store.messages.pane.error}` : tip;
}

/** The short title until the strip finds the tab too narrow for the whole one (TabStrip.tsx, markShort). */
const HIDDEN = { visibility: "hidden" } as const;

/** What the tab shows: a pin, its icon, its title, what it is doing, a fold mark, and room for its buttons. `titleId`:
 *  the shown tab's title labels the group's region (its frame's). */
function TabFace(props: { tab: Tab; face: PaneFace; titleId: string | undefined }) {
  const icon = useJaliIcons();
  const { node, tucked, folded } = props.tab;
  return (
    <>
      {node.pinned ? (
        <span className="jali-tab-pin" aria-hidden>
          <icon.pin {...ICON.tabSmall} />
        </span>
      ) : null}
      <PaneIcon node={node} at="tab" />
      {/* A short title (useTitle's `short`) takes the whole one's place once the tab is too narrow for it (the strip
          marks it `data-short`, tabs.css): the whole title stays the tab's name and tooltip. */}
      <span className="jali-tab-label">
        <span className="jali-tab-title" id={props.titleId}>
          {props.face.title}
        </span>
        {props.face.short ? (
          // Its text is the strip's to put in while it shows (markShort), so the tab's text is its whole title.
          <span
            className="jali-tab-short"
            data-text={props.face.short}
            aria-hidden
            style={HIDDEN}
          />
        ) : null}
      </span>
      <Activity activity={props.face.activity} />
      {folded ? (
        <span className="jali-tab-fold-mark" aria-hidden>
          <icon.fold {...ICON.tabMark} />
        </span>
      ) : null}
      {tucked ? <span className="jali-tab-space" aria-hidden /> : null}
      <span className="jali-tab-space" aria-hidden />
    </>
  );
}

/** The tab's put back and close, beside it for the pointer. */
function TabActions(props: {
  id: NodeId;
  title: string;
  tucked: boolean;
  dirty: boolean;
  putBackKeys: string;
}) {
  const icon = useJaliIcons();
  const store = useStore();
  const { id, title, dirty } = props;
  const { actions } = store;
  // A tab the app keeps open (`allow: { close: false }`) has no ×.
  const closes = useCan("close", id).ok;
  const words = store.messages;
  const tw = words.tabs;
  return (
    // Hidden from assistive tech (the tab's menu and keys do these), so a click must not leave focus on a button in
    // here: that is focus inside aria-hidden.
    <span className="jali-tab-actions" aria-hidden onMouseDown={(e) => e.preventDefault()}>
      {props.tucked ? (
        <button
          type="button"
          className="jali-tab-putback"
          tabIndex={-1}
          aria-label={tw.putBack(title)}
          title={words.keys.withKeys(tw.putBackTip, props.putBackKeys)}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => actions.putBack(id)}
        >
          <icon.putBack {...ICON.tab} aria-hidden />
        </button>
      ) : null}
      {closes ? (
        <button
          type="button"
          className="jali-tab-close"
          tabIndex={-1}
          aria-label={tw.close(title)}
          // The tab starts a drag on its press (data-drag-ok lets it past the button guard): a press on × closes.
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => actions.close(id)}
        >
          <icon.close {...ICON.tab} aria-hidden />
          {dirty ? <UnsavedMark /> : null}
        </button>
      ) : dirty ? (
        <UnsavedMark />
      ) : null}
    </span>
  );
}

/**
 * One tab of a strip, with what its own pane reports (live title, data-* attributes, unsaved mark, what it is doing):
 * it renders again when one of those changes, and the strip doesn't.
 *
 * A tab holds no controls (APG tabs, deletable tabs): its close and put back are its siblings in a presentational
 * wrapper. They are for the pointer: out of the tab order, and hidden from assistive technology, since a tablist may
 * own only tabs. The tab says what they do instead: Delete or Backspace closes it, and on a tucked tab the put back
 * command (which acts on a focused tucked tab) puts it back. Spacers inside the tab keep the buttons' room, so the
 * tab's box is as it was and the buttons sit on it.
 */
export function TabItem({
  tab,
  group,
  active,
  owner,
  renaming,
  drop,
  dir,
  reveal,
  onMenu,
  onLaidOut,
}: TabItemProps) {
  const { node: t, tucked, folded: isFolded } = tab;
  const store = useStore();
  const { actions } = store;
  const face = useTabFace(t, onLaidOut);
  const { title, activity } = face;
  const dirty = !!face.unsaved;
  const pinned = !!t.pinned;
  // Renaming: the field takes the tab's place until it closes.
  const RenameField = partOf(store.env, "renameField");
  if (renaming && RenameField)
    return (
      <div className="jali-tab-item is-renaming" role="presentation" data-renaming>
        <RenameField pane={t.id} title={title} />
      </div>
    );
  const putBackKeys = store.keymap.label("pane.putBack");
  const dom = store.dom.id;
  return (
    <div
      className="jali-tab-item"
      role="presentation"
      data-drag-ok
      data-unsaved={flag(dirty)}
      data-drop={drop}
      data-pinned={flag(pinned)}
      onPointerDown={(e) => {
        e.stopPropagation();
        startPaneDrag(store, e, t.id);
      }}
      // The middle button closes a tab, as in a browser: the same close as its ×. Its press would start autoscroll.
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onAuxClick={(e) => {
        if (e.button !== 1) return;
        e.preventDefault();
        actions.close(t.id);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu({ pane: t.id, x: e.clientX, y: e.clientY });
      }}
    >
      <div
        {...face.attributes}
        ref={active ? reveal : undefined}
        className={tabClass(active, tucked, isFolded)}
        data-tab={t.id}
        data-tucked={flag(tucked)}
        data-folded={flag(isFolded)}
        data-unsaved={flag(dirty)}
        data-activity={activity}
        aria-label={title}
        data-pinned={flag(pinned)}
        aria-description={tabDescription(
          store,
          { active, activity, pinned, dirty, tucked, folded: isFolded },
          putBackKeys,
        )}
        aria-keyshortcuts="Delete Backspace Shift+F10"
        aria-haspopup="menu"
        title={tabTip(store, title, isFolded, activity)}
        role="tab"
        id={tabId(dom, t.id)}
        aria-selected={active}
        aria-controls={panelId(dom, t.id)}
        tabIndex={active ? 0 : -1}
        onClick={() => actions.setActiveTab(group, t.id)}
        onDoubleClick={() => can(store, "startRename", t.id).ok && actions.startRename(t.id)}
        // Focus scrolls the strip by the browser's rule (a tab wider than the strip shows its end); put it right.
        onFocus={(e) => reveal(e.currentTarget)}
        onKeyDown={(e) => onTabKey(e, store, { group, id: t.id, dir, onMenu })}
      >
        <TabFace tab={tab} face={face} titleId={active ? titleId(dom, owner) : undefined} />
      </div>
      <TabActions id={t.id} title={title} tucked={tucked} dirty={dirty} putBackKeys={putBackKeys} />
    </div>
  );
}
