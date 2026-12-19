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
import { useRef, useState, type MouseEventHandler } from "react";
import { useJaliIcons } from "../icons/context";
import type { JaliIcon } from "../icons/types";
import { useDerived, useUi } from "../state/select";
import { useStore } from "../state/context";
import { ESCAPE, useKeymap, useNoHover } from "../state/ssr";
import { useCanPopOut, usePoppedOut } from "./popped";
import { paneActionsOf, popOutItem, type PaneActionId } from "./actions";
import { ICON } from "../icons/sized";
import { menuAt } from "../a11y/Menu";
import { useRovingKeys } from "../a11y/roving";
import { useFrame } from "./frame-context";

type ActionName = "zoom" | "fullscreen" | "popout" | "close" | "menu" | "tuck";

const ACTION_NAME: Record<PaneButton, ActionName> = {
  tuck: "tuck",
  maximise: "zoom",
  fullScreen: "fullscreen",
  popOut: "popout",
  close: "close",
};

const HIDDEN = { visibility: "hidden" } as const;

/** `item` among the buttons drawn (one for each of `buttons`), before Close, so Close stays in the corner. */
function beforeClose<T>(all: T[], buttons: PaneButton[], item: T) {
  const at = buttons.indexOf("close");
  all.splice(at < 0 ? all.length : at, 0, item);
}

/** One header action button with roving tabindex and focus/click tracking. */
function actionButton(
  name: ActionName,
  Icon: JaliIcon,
  label: string,
  tip: string,
  onClick: MouseEventHandler<HTMLButtonElement>,
  opts: {
    tabStop: ActionName | undefined;
    disabled?: boolean | undefined;
    pressed?: boolean | undefined;
    onSelect: (name: ActionName) => void;
  },
) {
  return (
    <button
      type="button"
      key={name}
      className={`jali-icon-btn jali-act-${name} jali-pane-action`}
      data-action={name}
      tabIndex={name === opts.tabStop ? 0 : -1}
      aria-label={label}
      aria-pressed={opts.pressed}
      aria-haspopup={name === "menu" ? "menu" : undefined}
      // Reachable when it can't tuck, so its reason can be read.
      aria-disabled={opts.disabled || undefined}
      title={tip}
      onFocus={() => opts.onSelect(name)}
      onClick={(e) => {
        opts.onSelect(name);
        onClick(e);
      }}
    >
      <Icon {...ICON.header} aria-hidden />
    </button>
  );
}

/** The roving tab stop among the rendered buttons: the tracked one if still shown, else the first. */
function tabStopOf(
  buttons: PaneButton[],
  more: boolean,
  active: ActionName | null,
): ActionName | undefined {
  const names = buttons.map((b) => ACTION_NAME[b]);
  if (more) beforeClose(names, buttons, "menu");
  return active && names.includes(active) ? active : names[0];
}

/** Roving tabindex state and ←/→/Home/End key handler for the header action toolbar. */
function useActionToolbar(buttons: PaneButton[], more: boolean) {
  const [active, setActive] = useState<ActionName | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const onKeyDown = useRovingKeys(() => [
    ...(bar.current?.querySelectorAll<HTMLElement>(".jali-pane-action") ?? []),
  ]);
  return { bar, onKeyDown, setActive, tabStop: tabStopOf(buttons, more, active) };
}

/** With the app's controls hidden too (`narrow` 2), the menu lists the pane's commands in their place: how many. */
const useMenuCommands = (id: NodeId, narrow: number) =>
  useUi(
    (s) => (narrow === 2 ? (own(s.paneCommands, id)?.length ?? 0) : 0),
    undefined,
    narrow === 2,
  );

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
  const { node, frame, face, chrome, narrow, full, openMenu } = useFrame();
  const { id } = node;
  const { title } = face;
  const { zoomed } = frame;
  const tabs = !!frame.group;
  const style = useHiddenOnTouch(frame.focused);
  const icon = useJaliIcons();
  const store = useStore();
  const { pane: t, keys } = store.messages;
  const { actions } = store;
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
  const toolbar = useActionToolbar(buttons, more);
  if (!buttons.length && !more) return null;
  const action = (
    name: ActionName,
    Icon: typeof icon.close,
    label: string,
    tip: string,
    onClick: MouseEventHandler<HTMLButtonElement>,
    pressed?: boolean,
  ) =>
    actionButton(name, Icon, label, tip, onClick, {
      tabStop: toolbar.tabStop,
      disabled: name === "tuck" && !home,
      pressed,
      onSelect: toolbar.setActive,
    });
  function toggle(
    name: "zoom" | "fullscreen",
    key: "restore" | "maximise" | "exitFullScreen" | "fullScreen",
    on: boolean,
    run: () => void,
  ) {
    const binding = on ? keymap.format(ESCAPE) : keymap.label(`pane.${name}`);
    return action(name, icon[key], t[key](title), keys.withKeys(t[`${key}Tip`], binding), run, on);
  }
  const all = buttons.map((b) => {
    switch (b) {
      case "tuck":
        return action(
          b,
          icon.tuck,
          home ? tuckLabel : t.tuck(title),
          tuckLabel,
          () => home && actions.tuck(id),
        );
      case "maximise":
        return toggle("zoom", zoomed ? "restore" : "maximise", zoomed, () =>
          actions.toggleZoom(id),
        );
      case "fullScreen":
        return toggle("fullscreen", full ? "exitFullScreen" : "fullScreen", full, () =>
          actions.toggleFullScreen(id),
        );
      case "popOut":
        return action(
          "popout",
          icon.popOut,
          popped ? t.bringBackPane(title) : t.popOut(title),
          popped ? t.bringBack : t.popOutTip,
          () => {
            const item = popOutItem(store, id, pop);
            if (item) chooseMenuItem(store, id, item);
          },
          popped,
        );
      case "close":
        return action(
          b,
          icon.close,
          t.close(title),
          keys.withKeys(closeHint, keymap.label("pane.close")),
          () => actions.close(id),
        );
    }
  });
  if (more)
    beforeClose(
      all,
      buttons,
      action("menu", icon.menu, t.menu(title), keys.withKeys(t.menuTip, "Shift+F10"), (e) =>
        openMenu(
          { pane: id, ...menuAt(e.currentTarget, store.get().dir, { end: true }) },
          e.currentTarget,
        ),
      ),
    );
  return (
    <div
      ref={toolbar.bar}
      role="toolbar"
      aria-label={t.actions(title)}
      aria-orientation="horizontal"
      className="jali-pane-actions"
      data-count={all.length}
      style={style}
      onKeyDown={toolbar.onKeyDown}
    >
      {all}
    </div>
  );
}
