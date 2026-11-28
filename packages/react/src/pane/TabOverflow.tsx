import { focusTab, mostPressing } from "@jali/core/adapter";
import type { Messages, NodeId, PaneActivity } from "@jali/core";
import { useJaliIcons } from "../icons/context";
import { Menu, menuAt, useMenu } from "../a11y/Menu";
import type { Tab } from "@jali/core/adapter";
import { useUi } from "../state/select";
import { useStore } from "../state/context";
import { Activity, shelfActivity } from "./Activity";
import { PaneIcon, usePaneFaces, type PaneFace } from "./face";
import { ICON } from "../icons/sized";
import { flag } from "../dom/attrs";
import type { JaliIcons } from "../icons/types";

type TabWords = Messages["tabs"];

/** A folded pane goes on working behind the chip: the chip says so, with the most pressing of its panes' activities. */
const behindChip = (folded: boolean, tabs: Tab[], faceOf: (node: Tab["node"]) => PaneFace) =>
  folded ? mostPressing(tabs.map(({ node }) => faceOf(node).activity)) : undefined;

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

/** One of the menu's panes. */
function OverflowItem(props: {
  tab: Tab;
  face: PaneFace;
  active: NodeId;
  /** The folded chip's menu lists only folded panes: no mark on each, and no column for the shown one's. */
  chip: boolean;
  onChoose: (id: NodeId) => void;
}) {
  const icon = useJaliIcons();
  const tw = useStore().messages.tabs;
  const { chip, face } = props;
  const { node: t, tucked, folded } = props.tab;
  const current = t.id === props.active;
  return (
    <button
      type="button"
      {...face.attributes}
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
      <PaneIcon node={t} at="menu" />
      <span className="jali-tab-menu-title">{face.title}</span>
      <Activity activity={face.activity} />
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
  // Focus goes back to the button as the menu closes.
  const menu = useMenu();
  const open = !!menu.at;
  // Its own panes' faces: it renders again when one of theirs changes, and for no other pane's.
  const faceOf = usePaneFaces(tabs.map((t) => t.node.id));
  const behind = behindChip(folded, tabs, faceOf);
  const dir = useUi((s) => s.dir);
  // Under the button, lined up with its end side.
  const toggle = (el: HTMLElement) =>
    open ? menu.close(false) : menu.open(menuAt(el, dir, { end: true, gap: 4 }), el);
  const choose = (id: NodeId) => {
    menu.close(false);
    onChoose(id);
    requestAnimationFrame(() => focusTab(store.dom, id));
  };
  const said = buttonWords(tw, folded, tabs.length, hiddenCount, behind);
  const named = menuWords(words, folded);

  return (
    <>
      <button
        type="button"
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
          toggle(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            e.nativeEvent.stopImmediatePropagation();
            toggle(e.currentTarget);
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
      {menu.at ? (
        <Menu
          at={menu.at}
          onClose={menu.close}
          trigger={menu.trigger}
          initial={(items) => items.find((el) => el.dataset.item === active)}
          className={named.className}
          aria-label={named.label}
          aria-description={named.description}
        >
          {/* Folded: a quiet heading naming what these are, the panes, then a foot saying nothing needs doing. The
              description above says the same for assistive technology, so these are hidden from it. Divs, not
              paragraphs: an app's own paragraph styles (a reset, a prose margin) never reach Jali's menu. */}
          <FoldedHeading on={folded} tw={tw} />
          {tabs.map((tab) => (
            <OverflowItem
              key={tab.node.id}
              tab={tab}
              face={faceOf(tab.node)}
              active={active}
              chip={folded}
              onChoose={choose}
            />
          ))}
          <FoldedFoot on={folded} tw={tw} icon={icon} />
        </Menu>
      ) : null}
    </>
  );
}
