import {
  appMenuOf,
  can,
  chooseMenuItem,
  own,
  buttonsOf,
  tuckHome,
  type Chrome,
  type JaliStore,
  type Keymap,
  type PaneButton,
} from "@jali/core/adapter";
import type { NodeId } from "@jali/core";
import type { ReactElement } from "react";
import { useJaliIcons } from "../icons/context";
import { useDerived, useUi } from "../state/select";
import { useStore } from "../state/context";
import { ESCAPE, useKeymap, useNoHover } from "../state/ssr";
import { useCanPopOut, usePoppedOut } from "./popped";
import { paneActionsOf, popOutItem, type PaneActionId } from "./actions";
import { ICON } from "../icons/sized";
import { menuAt } from "../a11y/Menu";
import { useFrame } from "./frame-context";

const HIDDEN = { visibility: "hidden" } as const;

/** `el` among the buttons `all` drawn (one for each of `buttons`), before Close, so Close stays in the corner. */
function beforeClose(all: ReactElement[], buttons: PaneButton[], el: ReactElement) {
  const at = buttons.indexOf("close");
  all.splice(at < 0 ? all.length : at, 0, el);
}

/** With the app's controls hidden too (`narrow` 2), the menu lists the pane's commands in their place: how many. */
const useMenuCommands = (id: NodeId, narrow: number) =>
  useUi((s) => (narrow === 2 ? (own(s.paneCommands, id)?.length ?? 0) : 0));

/** Without hover (touch), a pane's buttons show on the focused pane only: a tap on another pane's header focuses it and
 *  its buttons come, so a stray tap never lands on one it couldn't see. Hidden, not gone: nothing moves as focus does. */
const useHiddenOnTouch = (focused: boolean) => (useNoHover() && !focused ? HIDDEN : undefined);

/** The menu item each button stands for: the ⋯ shows when the menu offers something no button does. */
const COVERS: Record<PaneButton, PaneActionId> = {
  close: "close",
  maximise: "zoom",
  fullScreen: "full-screen",
  tuck: "tuck",
  popOut: "pop-out",
};

/** What a narrow header moves into ⋯; Close and ⋯ itself stay. */
const MOVES: ReadonlySet<PaneButton> = /* @__PURE__ */ new Set([
  "tuck",
  "maximise",
  "fullScreen",
  "popOut",
]);

/** What the header shows, worked out from the whole instance: compared by value, so a change elsewhere (a divider
 *  moved, another pane's title) doesn't re-render every pane's header. */
interface Plan {
  home: boolean;
  tuckLabel: string;
  closeHint: string;
  buttons: PaneButton[];
  /** The menu offers something no button does. */
  menuMore: boolean;
}
const samePlan = (a: Plan, b: Plan) =>
  a.home === b.home &&
  a.tuckLabel === b.tuckLabel &&
  a.closeHint === b.closeHint &&
  a.menuMore === b.menuMore &&
  a.buttons.length === b.buttons.length &&
  a.buttons.every((x, i) => x === b.buttons[i]);

/** What the header shows, from the instance as it is now (`useDerived` keeps it while it is the same). */
function planOf(
  store: JaliStore,
  keymap: Keymap,
  p: {
    id: NodeId;
    title: string;
    zoomed: boolean;
    chrome: Chrome;
    tabs: boolean;
    narrow: number;
    full: boolean;
    pop: boolean;
    popped: boolean;
  },
): Plan {
  const { id, title, chrome, zoomed, tabs, narrow, full, pop, popped } = p;
  const { pane: t, keys } = store.messages;
  const x = store.snapshot();
  const home = tuckHome(x, id);
  // When tuck is refused, the button says why in the announcer's own words (state/messages.ts).
  const tuckLabel = home
    ? keys.withKeys(t.tuckInto(x.m.title(home)), keymap.label("pane.tuck"))
    : (can(store, "tuck", id).message ?? t.cantTuck(title));
  // A curated page's view closes back into the tabs above.
  const closeHint = x.s.page && x.m.pane(id)?.role ? t.closeViewTip : t.closeTip;
  // Jali's own items in the menu (pane/actions.ts): Pop out or Bring back, as the button is now.
  const items = paneActionsOf(store, id, pop).flat();
  // A narrow header keeps its title: what the menu also offers moves into it, and a tuck that can't happen goes.
  const inMenu = new Set(items.map((i) => i.id));
  const buttons = buttonsOf(x, id, { chrome, zoomed, full, tabs, popped }).filter(
    (b) =>
      (b !== "popOut" || pop) &&
      !(narrow && MOVES.has(b) && (inMenu.has(COVERS[b]) || (b === "tuck" && !home))),
  );
  const shown = new Set(buttons.map((b) => COVERS[b]));
  // The app's items are asked for only when Jali's alone don't already show ⋯.
  const menuMore = items.some((i) => !shown.has(i.id)) || appMenuOf(store, id).length > 0;
  return { home: !!home, tuckLabel, closeHint, buttons, menuMore };
}

/**
 * The header's buttons (`buttons`: Jali's choice unless the app's), then ⋯ for the rest of the pane's menu: 26px
 * targets, 4px apart. Tuck is a plain minus: it puts the pane behind the pane it would join.
 */
export function HeaderActions() {
  // How far a narrow header has given way (`narrow`, header-width.ts): 1 or more, the buttons the menu also offers
  // move into it. A header that shows a tab strip (`tabs`) has no Close of its own unless the chrome says so.
  const { node, frame, face, chrome, narrow, openMenu } = useFrame();
  const { id } = node;
  const { title } = face;
  const { zoomed } = frame;
  const tabs = !!frame.group;
  const style = useHiddenOnTouch(frame.focused);
  const icon = useJaliIcons();
  const store = useStore();
  const { pane: t, keys } = store.messages;
  const { actions } = store;
  // On the whole screen, the way back is Exit full screen; Maximise's Restore would leave half of it.
  const full = useUi((s) => s.fullScreen === id);
  const popped = usePoppedOut(store, id).out;
  const pop = useCanPopOut(store);
  // Key labels as the server printed them until hydration, then the reader's own.
  const keymap = useKeymap();
  const { home, tuckLabel, closeHint, buttons, menuMore } = useDerived(
    () => planOf(store, keymap, { id, title, zoomed, chrome, tabs, narrow, full, pop, popped }),
    samePlan,
    [store, id, title, zoomed, chrome, tabs, narrow, full, pop, popped, keymap],
  );
  const commands = useMenuCommands(id, narrow);
  // ⋯ when the menu has more than the buttons: everything allowed is always one click away, on touch too.
  const more = commands > 0 || menuMore;
  if (!buttons.length && !more) return null;
  const button = (b: PaneButton) => {
    switch (b) {
      case "tuck":
        return (
          <button
            type="button"
            key={b}
            className="jali-icon-btn jali-act-tuck jali-pane-action"
            data-action="tuck"
            aria-label={home ? tuckLabel : t.tuck(title)}
            title={tuckLabel}
            // Reachable when it can't tuck, so its reason (the name and tooltip) can be read.
            aria-disabled={!home || undefined}
            onClick={() => home && actions.tuck(id)}
          >
            <icon.tuck {...ICON.header} aria-hidden />
          </button>
        );
      case "maximise":
        return <ZoomButton key={b} id={id} title={title} zoomed={zoomed} />;
      case "fullScreen":
        return <FullScreenButton key={b} id={id} title={title} />;
      case "popOut":
        return (
          <button
            type="button"
            key={b}
            className="jali-icon-btn jali-act-popout jali-pane-action"
            data-action="popout"
            aria-label={popped ? t.bringBackPane(title) : t.popOut(title)}
            aria-pressed={popped}
            title={popped ? t.bringBack : t.popOutTip}
            // The menu's own action (pane/actions.ts), so the button and ⋯ can't disagree on what it does.
            onClick={() => {
              const item = popOutItem(store, id, pop);
              if (item) chooseMenuItem(store, id, item);
            }}
          >
            <icon.popOut {...ICON.header} aria-hidden />
          </button>
        );
      case "close":
        return (
          <button
            type="button"
            key={b}
            className="jali-icon-btn jali-act-close jali-pane-action"
            data-action="close"
            onClick={() => actions.close(id)}
            aria-label={t.close(title)}
            title={keys.withKeys(closeHint, keymap.label("pane.close"))}
          >
            <icon.close {...ICON.header} aria-hidden />
          </button>
        );
    }
  };
  const all = buttons.map(button);
  // ⋯ sits before Close.
  if (more)
    beforeClose(
      all,
      buttons,
      <button
        type="button"
        key="menu"
        className="jali-icon-btn jali-act-menu jali-pane-action"
        data-action="menu"
        aria-label={t.menu(title)}
        aria-haspopup="menu"
        title={keys.withKeys(t.menuTip, "Shift+F10")}
        onClick={(e) =>
          openMenu(
            { pane: id, ...menuAt(e.currentTarget, store.get().dir, { end: true }) },
            e.currentTarget,
          )
        }
      >
        <icon.menu {...ICON.header} aria-hidden />
      </button>,
    );
  return (
    <div className="jali-pane-actions" data-count={all.length} style={style}>
      {all}
    </div>
  );
}

function ZoomButton({ id, title, zoomed }: { id: string; title: string; zoomed: boolean }) {
  const icon = useJaliIcons();
  const { actions, messages } = useStore();
  const keymap = useKeymap();
  const { pane: t, keys } = messages;
  return (
    <button
      type="button"
      className="jali-icon-btn jali-act-zoom jali-pane-action"
      data-action="zoom"
      onClick={() => actions.toggleZoom(id)}
      aria-label={zoomed ? t.restore(title) : t.maximise(title)}
      aria-pressed={zoomed}
      title={
        zoomed
          ? keys.withKeys(t.restoreTip, keymap.format(ESCAPE))
          : keys.withKeys(t.maximiseTip, keymap.label("pane.zoom"))
      }
    >
      {zoomed ? (
        <icon.restore {...ICON.header} aria-hidden />
      ) : (
        <icon.maximise {...ICON.header} aria-hidden />
      )}
    </button>
  );
}

function FullScreenButton({ id, title }: { id: string; title: string }) {
  const icon = useJaliIcons();
  const { actions, messages } = useStore();
  const keymap = useKeymap();
  const full = useUi((s) => s.fullScreen === id);
  const { pane: t, keys } = messages;
  return (
    <button
      type="button"
      className="jali-icon-btn jali-act-fullscreen jali-pane-action"
      data-action="fullscreen"
      onClick={() => actions.toggleFullScreen(id)}
      aria-label={full ? t.exitFullScreen(title) : t.fullScreen(title)}
      aria-pressed={full}
      title={
        full
          ? keys.withKeys(t.exitFullScreenTip, keymap.format(ESCAPE))
          : keys.withKeys(t.fullScreenTip, keymap.label("pane.fullscreen"))
      }
    >
      {full ? (
        <icon.exitFullScreen {...ICON.header} aria-hidden />
      ) : (
        <icon.fullScreen {...ICON.header} aria-hidden />
      )}
    </button>
  );
}
