import { own, cssString, mostPressing, roleOf, titleOf } from "@jali/core/adapter";
import type { Messages, NodeId, PaneActivity } from "@jali/core";
import { useCallback, useRef, useState } from "react";
import { useJaliIcons } from "../icons/context";
import { Menu } from "../a11y/Menu";
import type { Tab } from "@jali/core/adapter";
import { useEntriesOf, useUi } from "../state/select";
import { useStore, type ReactJaliStore } from "../state/context";
import { KindIcon } from "./icons";
import { Activity, shelfActivity } from "./Activity";
import { ICON } from "../icons/sized";
import type { JaliIcons } from "../icons/types";

type TabWords = Messages["tabs"];

/** Its own panes' live titles, data-* attributes and activity: it renders again when one of those changes, and for no
 *  other pane's. */
function useReports(tabs: Tab[]) {
  const ids = tabs.map((t) => t.node.id);
  const titles = useEntriesOf((s) => s.titles, ids);
  const marks = useEntriesOf((s) => s.paneAttributes, ids);
  const activity = useEntriesOf((s) => s.activity, ids);
  return { titles, marks, activity };
}

/** Whether the menu is open, and the button that opens it. */
function useOpen() {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return { open, setOpen, btn };
}

/** A folded pane goes on working behind the chip: the chip says so, with the most pressing of its panes' activities. */
const behindChip = (folded: boolean, tabs: Tab[], reports: ReturnType<typeof useReports>) =>
  folded ? mostPressing(tabs.map(({ node }) => own(reports.activity, node.id))) : undefined;

/** The button's class, name, description, tooltip and count: the folded chip's, or the "+N"'s. */
function buttonWords(
  tw: TabWords,
  folded: boolean,
  n: number,
  hidden: number,
  behind?: PaneActivity,
) {
  if (folded)
    return {
      className: "jali-tab-folded",
      label: tw.foldedChipLabel(n, behind),
      description: tw.foldedDescription,
      title: tw.foldedChipTip,
      hiddenCount: undefined,
    };
  return {
    className: "jali-tab-more",
    label: tw.all(n, hidden),
    description: undefined,
    title: tw.allTip,
    hiddenCount: hidden,
  };
}

/** The menu's class, name and description: the folded chip's, with its note, or every tab's. */
const menuWords = (words: Messages, folded: boolean) =>
  folded
    ? {
        className: "jali-tab-menu jali-tab-menu-folded",
        label: words.shelf.menuFolded,
        description: words.tabs.foldedNote,
      }
    : { className: "jali-tab-menu", label: words.tabs.menuLabel, description: undefined };

/** What the button shows: the folded chip's mark, words, count and activity, or the "+N". */
function ButtonFace(props: {
  icon: JaliIcons;
  tw: TabWords;
  folded: boolean;
  count: number;
  hiddenCount: number;
  behind: PaneActivity | undefined;
}) {
  const { icon, tw, count } = props;
  if (!props.folded)
    return (
      <>
        <span className="tab-more-n">{tw.moreCount(props.hiddenCount)}</span>
        <icon.more {...ICON.tabSmall} aria-hidden />
      </>
    );
  return (
    <>
      <icon.fold {...ICON.tabSmall} aria-hidden />
      <span className="jali-tab-folded-words">{tw.foldedChip(count)}</span>
      {/* A narrow header shows the count alone (styles/tabs.css); the chip's name still says it in full. */}
      <span className="jali-tab-folded-count" aria-hidden>
        {count}
      </span>
      <Activity activity={props.behind} shape />
    </>
  );
}

/** A small mark after an item's title: folded, or tucked. */
function ItemMark(props: { on: boolean; icon: JaliIcons["fold"]; text: string }) {
  if (!props.on) return null;
  return (
    <small className="jali-tab-menu-mark">
      <props.icon {...ICON.menuSmall} aria-hidden />
      {props.text}
    </small>
  );
}

/** A data-* or ARIA flag: present when on, absent (not "false") when off. */
const flag = (on: boolean) => on || undefined;

/** What an item says it is beyond its name: folded, or tucked. */
const itemDescription = (tw: TabWords, folded: boolean, tucked: boolean) =>
  folded ? tw.foldedDescription : tucked ? tw.tuckedDescription : undefined;

/** The column that marks the shown tab. */
function CheckColumn(props: { on: boolean; current: boolean; icon: JaliIcons }) {
  const { icon } = props;
  if (!props.on) return null;
  return (
    <span className="jali-tab-menu-check" aria-hidden>
      {props.current ? <icon.current {...ICON.menuMark} /> : null}
    </span>
  );
}

/** A role pane in a curated page shows its role's icon; anything else its kind's. */
function ItemIcon(props: { store: ReactJaliStore; node: Tab["node"]; page: boolean }) {
  const { node } = props;
  const role = props.page && node.role ? roleOf(props.store.env.profile!, node.role) : undefined;
  if (role) return <role.icon {...ICON.menu} aria-hidden />;
  return <KindIcon kind={node.ref.kind} {...ICON.menu} />;
}

/** One of the menu's panes. */
function OverflowItem(props: {
  store: ReactJaliStore;
  icon: JaliIcons;
  tab: Tab;
  active: NodeId;
  /** The folded chip's menu lists only folded panes: no mark on each, and no column for the shown one's. */
  chip: boolean;
  page: boolean;
  reports: ReturnType<typeof useReports>;
  onChoose: (id: NodeId) => void;
}) {
  const { store, icon, chip, reports } = props;
  const { node: t, tucked, folded } = props.tab;
  const tw = store.messages.tabs;
  const env = store.env;
  const current = t.id === props.active;
  return (
    <button
      type="button"
      {...own(reports.marks, t.id)}
      role="menuitem"
      className={`jali-tab-menu-item${current ? " is-active" : ""}`}
      data-item={t.id}
      data-folded={flag(folded && !chip)}
      data-tucked={flag(tucked)}
      aria-current={flag(current)}
      aria-description={itemDescription(tw, folded, tucked)}
      tabIndex={-1}
      onClick={() => props.onChoose(t.id)}
    >
      {/* The folded menu lists only panes not shown: no mark, so no column for one. */}
      <CheckColumn on={!chip} current={current} icon={icon} />
      <ItemIcon store={store} node={t} page={props.page} />
      <span className="jali-tab-menu-title">{titleOf(env, t, reports.titles)}</span>
      <Activity activity={own(reports.activity, t.id)} />
      <ItemMark on={folded && !chip} icon={icon.fold} text={tw.folded} />
      <ItemMark on={tucked} icon={icon.putBack} text={tw.tucked} />
      {chip ? (
        <span className="jali-tab-menu-hint" aria-hidden>
          {tw.foldedShow}
        </span>
      ) : null}
    </button>
  );
}

/** The folded menu's quiet heading naming what these are, and its foot saying nothing needs doing. */
function FoldedHeading(props: { on: boolean; tw: TabWords }) {
  if (!props.on) return null;
  return (
    <div className="jali-tab-menu-heading" aria-hidden>
      {props.tw.foldedHeading}
    </div>
  );
}
function FoldedFoot(props: { on: boolean; tw: TabWords; icon: JaliIcons }) {
  const { icon } = props;
  if (!props.on) return null;
  return (
    <div className="jali-tab-menu-foot" aria-hidden>
      <icon.fold {...ICON.menuSmall} aria-hidden />
      <span>{props.tw.foldedFoot}</span>
    </div>
  );
}

/**
 * The "+N" at the end of a tab strip that overflows: opens a menu of every tab in the group, marks included. With
 * `folded`, the "N folded" chip instead: the panes the layout folded into this place, which it doesn't show as tabs,
 * with a note saying why; picking one shows it here.
 */
export function TabOverflow({
  tabs,
  active,
  hiddenCount = 0,
  folded = false,
  onChoose,
}: {
  tabs: Tab[];
  active: NodeId;
  hiddenCount?: number;
  folded?: boolean;
  onChoose: (id: NodeId) => void;
}) {
  const store = useStore(),
    words = store.messages,
    tw = words.tabs;
  const icon = useJaliIcons();
  const { open, setOpen, btn } = useOpen();
  const page = useUi((s) => !!s.page);
  const reports = useReports(tabs);
  const behind = behindChip(folded, tabs, reports);
  const dir = useUi((s) => s.dir);

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
    // Made once: the button is a ref and setOpen a state setter.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);
  // Under the button, lined up with its end side: its right edge, or its left edge right to left.
  const at = () => {
    const r = btn.current!.getBoundingClientRect();
    return { x: dir === "rtl" ? r.left : r.right, y: r.bottom + 4, end: true };
  };
  const choose = (id: NodeId) => {
    setOpen(false);
    onChoose(id);
    requestAnimationFrame(() =>
      store.dom
        .root()
        .querySelector<HTMLElement>(`[role="tab"][data-tab=${cssString(id)}]`)
        ?.focus({ preventScroll: true }),
    );
  };
  const said = buttonWords(tw, folded, tabs.length, hiddenCount, behind);
  const menu = menuWords(words, folded);

  return (
    <>
      <button
        type="button"
        ref={btn}
        className={said.className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={said.label}
        aria-description={said.description}
        title={said.title}
        data-hidden-count={said.hiddenCount}
        data-activity={shelfActivity(behind)?.state}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            e.nativeEvent.stopImmediatePropagation();
            setOpen(true);
          }
        }}
      >
        <ButtonFace
          icon={icon}
          tw={tw}
          folded={folded}
          count={tabs.length}
          hiddenCount={hiddenCount}
          behind={behind}
        />
      </button>
      {open ? (
        <Menu
          at={at()}
          onClose={close}
          trigger={btn}
          initial={(items) => items.find((el) => el.dataset.item === active)}
          className={menu.className}
          aria-label={menu.label}
          aria-description={menu.description}
        >
          {/* Folded: a quiet heading naming what these are, the panes, then a foot saying nothing needs doing. The
              description above says the same for assistive technology, so these are hidden from it. Divs, not
              paragraphs: an app's own paragraph styles (a reset, a prose margin) never reach Jali's menu. */}
          <FoldedHeading on={folded} tw={tw} />
          {tabs.map((tab) => (
            <OverflowItem
              key={tab.node.id}
              store={store}
              icon={icon}
              tab={tab}
              active={active}
              chip={folded}
              page={page}
              reports={reports}
              onChoose={choose}
            />
          ))}
          <FoldedFoot on={folded} tw={tw} icon={icon} />
        </Menu>
      ) : null}
    </>
  );
}
