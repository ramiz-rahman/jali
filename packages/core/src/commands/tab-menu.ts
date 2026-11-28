/**
 * A tab's own menu (right-click, Shift+F10 or the menu key on a tab): Jali's items for that tab, then the app's
 * (`createJali({ tabMenu })`). The items act on the tab the menu was opened on, not the focused pane.
 *
 * A menu shows what was true when it opened, and each item runs an intent worked out when it is chosen: Move right is
 * "move this tab one place right of where it is now", Pin sets pinned, never toggles. An intent the layout has moved
 * past (the tab closed, already at the end) is refused by its step, typed, like any other action. Whether an item is
 * offered is its step's own answer (`can`): the menu only chooses hiding or greying it out.
 */
import type { NodeId, ObjectRef } from "../layout/types";
import { can } from "../actions";
import type { ActionResult } from "../state/commit/outcome";
import type { JaliStore } from "../state/store";

/** One item in a tab's menu. */
export interface TabMenuItem {
  /** Unique in the menu. */
  id: string;
  title: string;
  /** Run it, when chosen: `pane` is the pane the menu is for, as it is now (it may show another object than when the
   *  menu opened). Not run when the pane is gone. */
  run(pane: { id: NodeId; ref: ObjectRef }): void;
  /** Greyed out; text says why, and screen readers read it. */
  disabled?: boolean | string | undefined;
  /** A checkbox item: shown ticked when true, unticked when false. Leave it out for a plain item. */
  checked?: boolean | undefined;
  /** A key hint shown beside the title, such as `keyHint("Mod+D")`. A label only. */
  keys?: string | undefined;
}

/** The app's items for a tab's menu, after Jali's. `undefined` or `[]`: none for this pane. */
export type TabMenu = (pane: { id: NodeId; ref: ObjectRef }) => readonly TabMenuItem[] | undefined;

/** The ids of Jali's own items in a pane's menu. */
export type PaneMenuId =
  | "close"
  | "close-others"
  | "close-after"
  | "rename"
  | "pin"
  | "move-left"
  | "move-right"
  | "unmerge"
  | "move-out-of-row"
  | "split-right"
  | "split-down"
  | "zoom"
  | "full-screen"
  | "tuck";

/** One of Jali's own items in a pane's menu. */
export interface PaneMenuItem extends TabMenuItem {
  id: PaneMenuId;
}

/** The menu for tab `id`, in groups (a separator between each): Jali's (paneMenuOf), then the app's (appMenuOf). */
export function tabMenuOf(store: JaliStore, id: NodeId): TabMenuItem[][] {
  const own: TabMenuItem[][] = paneMenuOf(store, id);
  const app = appMenuOf(store, id);
  return app.length ? [...own, app] : own;
}

/** The app's items for pane `id`'s menu (`createJali({ tabMenu })`): its code runs, so ask only for a menu. */
export function appMenuOf(store: JaliStore, id: NodeId): TabMenuItem[] {
  const node = store.model().pane(id);
  return node ? [...(store.env.tabMenu?.({ id, ref: node.ref }) ?? [])] : [];
}

/** Choose `item` of pane `id`'s menu: it runs with the pane as it is now, or not at all when the pane is gone. */
export function chooseMenuItem(store: JaliStore, id: NodeId, item: TabMenuItem): void {
  const node = store.model().pane(id);
  if (node && !item.disabled) item.run({ id, ref: node.ref });
}

/** A pane's menu being made: the pane, what it reads, and the items offered so far. */
interface Menu {
  store: JaliStore;
  id: NodeId;
  /** The pane's own group of tabs, if it has one. */
  st: unknown;
  pinned: boolean;
  zoomed: boolean;
  fullScreen: boolean;
  rtl: boolean;
  t: JaliStore["messages"]["tabs"];
  a: JaliStore["actions"];
  keys: (command: string) => string | undefined;
  items: PaneMenuItem[];
}

const hidden = (r: ActionResult) => r.reason === "not-allowed" || r.reason === "unavailable";
/** Shown whenever it is refused, greyed out. */
const always = () => false;
/** Left out whenever it is refused. */
const leftOut = () => true;

/** An item whose step refuses: left out where the app turns it off or the instance can't do it at all; greyed out,
 *  saying why, where it can't now. */
function offer(
  u: Menu,
  answer: ActionResult,
  item: Omit<PaneMenuItem, "disabled">,
  hide: (r: ActionResult) => boolean = hidden,
): void {
  if (answer.ok) return void u.items.push(item);
  if (!hide(answer)) u.items.push({ ...item, disabled: answer.message ?? true });
}

/** Close, and closing the other tabs: that needs tabs, and a pane on its own (its header's menu) has none. */
function closeItems(u: Menu): PaneMenuItem[] {
  const { store, id, t, a } = u;
  offer(u, can(store, "close", id), {
    id: "close",
    title: t.closeTab,
    keys: u.keys("pane.close"),
    run: () => void a.close(id),
  });
  if (u.st)
    for (const which of ["others", "after"] as const)
      offer(
        u,
        can(store, "closeTabs", id, which),
        {
          id: which === "others" ? "close-others" : "close-after",
          title: which === "others" ? t.closeOtherTabs : t.closeTabsAfter(u.rtl ? "left" : "right"),
          run: () => void store.run("closeTabs", id, which),
        },
        always,
      );
  return u.items.splice(0);
}

/** A tab's own: rename, pin, move along the strip, move out of the tabs. */
function moveItems(u: Menu): PaneMenuItem[] {
  if (!u.st) return u.items.splice(0);
  const { store, id, t, a, pinned } = u;
  offer(
    u,
    can(store, "startRename", id),
    {
      id: "rename",
      title: t.rename,
      keys: u.keys("pane.rename"),
      run: () => void a.startRename(id),
    },
    leftOut,
  );
  // Pin and Unpin set what the menu showed: chosen after the tab was pinned elsewhere, Pin changes nothing.
  offer(u, can(store, "setPinned", id, !pinned), {
    id: "pin",
    title: t.pinTab,
    checked: pinned,
    run: () => void store.run("setPinned", id, !pinned),
  });
  for (const side of ["left", "right"] as const)
    offer(
      u,
      can(store, "moveTabToward", side, id),
      {
        id: side === "left" ? "move-left" : "move-right",
        title: t.moveTab(side),
        keys: u.keys(`tab.move.${side}`),
        run: () => void a.moveTabToward(side, id),
      },
      (r) => r.reason === "not-allowed",
    );
  offer(u, can(store, "unmerge", id), {
    id: "unmerge",
    title: t.moveOutOfTabs,
    keys: u.keys("pane.unmerge"),
    run: () => void a.unmerge(id),
  });
  return u.items.splice(0);
}

/** Splitting beside it: right, or down. */
function splitItems(u: Menu): void {
  for (const dir of ["right", "bottom"] as const) {
    const right = dir === "right";
    offer(
      u,
      can(u.store, "split", u.id, dir),
      {
        id: right ? "split-right" : "split-down",
        title: right ? u.t.splitRight : u.t.splitDown,
        keys: u.keys(right ? "pane.split.right" : "pane.split.down"),
        run: () => void u.a.split(u.id, dir),
      },
      leftOut,
    );
  }
}

/** Where the pane is: out of its row, split, maximised, full screen, tucked. */
function arrangeItems(u: Menu): PaneMenuItem[] {
  const { store, id, t, a, zoomed, fullScreen } = u;
  // A pane in a row that scrolls sideways can leave it from here, whichever pane of the row it is.
  offer(u, can(store, "moveOutOfRow", id), {
    id: "move-out-of-row",
    title: t.moveOutOfRow,
    keys: u.keys("pane.move.out"),
    run: () => void a.moveOutOfRow(id),
  });
  splitItems(u);
  offer(
    u,
    can(store, "toggleZoom", id),
    {
      id: "zoom",
      title: zoomed ? t.restore : t.maximise,
      keys: u.keys("pane.zoom"),
      // What the menu showed, set: never a toggle of whatever is maximised by the time it is chosen.
      run: () => void store.run("setZoom", id, !zoomed),
    },
    leftOut,
  );
  offer(
    u,
    can(store, "toggleFullScreen", id),
    {
      id: "full-screen",
      title: fullScreen ? t.exitFullScreen : t.fullScreen,
      keys: u.keys("pane.fullscreen"),
      run: () => void store.run("setFullScreen", id, !fullScreen),
    },
    leftOut,
  );
  // A pane on its own (no tabs) can be tucked from its menu; a tab's group is already its neighbour.
  if (!u.st && !zoomed)
    offer(
      u,
      can(store, "tuck", id),
      { id: "tuck", title: t.tuck, keys: u.keys("pane.tuck"), run: () => void a.tuck(id) },
      leftOut,
    );
  return u.items.splice(0);
}

/** Jali's own items for pane `id`'s menu, in groups: close, move and arrange. No app code runs. */
export function paneMenuOf(store: JaliStore, id: NodeId): PaneMenuItem[][] {
  const { m, s } = store.snapshot();
  const node = m.pane(id);
  if (!node) return [];
  const u: Menu = {
    store,
    id,
    st: m.stackOf(id),
    pinned: !!node.pinned,
    zoomed: s.view.zoomed === id,
    fullScreen: s.fullScreen === id,
    rtl: store.ctx().dir === "rtl",
    t: store.messages.tabs,
    a: store.actions,
    keys: (command) => store.keymap.label(command) || undefined,
    items: [],
  };
  return [closeItems(u), moveItems(u), arrangeItems(u)].filter((g) => g.length);
}
