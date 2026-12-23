import { observeResize, tabGroups } from "@jali/core/adapter";
import { fadeEdges, revealTab, scrolledOut } from "../dom/scroll";
import type { NodeId } from "@jali/core";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useJaliIcons } from "../icons/context";
import type { Frame, JaliStore, Tab } from "@jali/core/adapter";
import { useStore } from "../state/context";
import { useCan, useUi } from "../state/select";
import { TabIndicator } from "./TabIndicator";
import { TabItem } from "./TabItem";
import { PaneMenu, type PaneMenuAt } from "../pane/PaneMenu";
import { TabOverflow } from "./TabOverflow";
import { ICON } from "../icons/sized";
import { useRovingKeys } from "../a11y/roving";
import { useMenu } from "../a11y/Menu";

const SHOWN_TAB = '[role="tab"][aria-selected="true"]';

type Ref<T> = RefObject<T | null>;

/**
 * How wide the strip's tabs are, first to last: their own boxes, not the strip's scrollWidth, which also counts what
 * sticks out of a shown tab shortened to fit (the parts of it that don't shrink). That tab is shown, so it hides nothing.
 */
function tabsExtent(strip: HTMLElement): number {
  let from = Infinity,
    to = -Infinity;
  for (const part of strip.children) {
    if (!part.matches(".jali-tab-item, .jali-tab-sep")) continue;
    const r = part.getBoundingClientRect();
    from = Math.min(from, r.left);
    to = Math.max(to, r.right);
  }
  return to > from ? to - from : 0;
}

/**
 * The room the tabs have and the widths they need, read from what the overflow button doesn't change: the bar's width
 * (it fills the header), each tab's width but the shown one's (while the tabs overflow, a tab that isn't shown is at
 * its least, which the button doesn't change), and the shown
 * one's title (a shortened tab keeps its whole title, cut off). The same with the button as without it.
 */
function roomOf(bar: HTMLElement, shown: HTMLElement | null): string {
  let w = 0;
  for (const item of bar.querySelectorAll<HTMLElement>(".jali-tablist .jali-tab-item"))
    w +=
      item === shown?.parentElement
        ? (shown.querySelector<HTMLElement>(".jali-tab-title")?.scrollWidth ?? 0)
        : item.offsetWidth;
  return `${bar.clientWidth} ${w}`;
}

/** How much of what an element holds is cut off, in pixels. */
const cutOff = (el: HTMLElement | null | undefined) => (el ? el.scrollWidth - el.clientWidth : 0);

/**
 * The scrolling part keeps room for the whole shown tab (pane.css): pinned tabs give way for it first. Whole: its
 * width with its title uncut, since tabs share a short strip by giving up some of their titles. The same however
 * short the strip is, so a strip given its room back is right at once: what a squeezed tab cuts off counts too.
 */
function keepShownRoom(el: HTMLElement, shown: HTMLElement | null): number {
  const title = shown?.querySelector<HTMLElement>(".jali-tab-title");
  const want = (shown?.parentElement?.scrollWidth ?? 0) + cutOff(shown) + cutOff(title);
  // Only pinned tabs precede the strip. Beside them this sets its minimum width, so write after resize delivery.
  if (el.previousElementSibling)
    requestAnimationFrame(() => el.style.setProperty("--jali-shown-tab", `${want}px`));
  return want;
}

/** A tab squeezed below its whole title shows its short one, where its pane gave one (tabs.css, `data-short`). */
function markShort(bar: HTMLElement) {
  for (const tab of bar.querySelectorAll<HTMLElement>('.jali-tablist [role="tab"]')) {
    const whole = tab.querySelector<HTMLElement>(".jali-tab-title");
    const short = tab.querySelector<HTMLElement>(".jali-tab-short");
    if (!whole) continue;
    // No short title (any more): the whole one shows, even if an earlier short one had hidden it.
    const on = !!short && whole.scrollWidth > whole.clientWidth + 1;
    tab.toggleAttribute("data-short", on);
    whole.style.visibility = on ? "hidden" : "";
    if (!short) continue;
    // Both stay laid out in one place (tabs.css), so the whole title is measured while the short one shows.
    short.style.visibility = on ? "" : "hidden";
    short.textContent = on ? (short.dataset.text ?? "") : "";
  }
}

/**
 * Whether the tabs overflow. Without the overflow button, when they are wider than the strip. (Read from the page,
 * not state: the resize observer calls the measure of the render it was set up in.)
 */
function overflows(
  el: HTMLElement,
  bar: HTMLElement | null,
  shown: HTMLElement | null,
  cameIn: { current: string | null },
): boolean {
  const more = bar?.querySelector<HTMLElement>(":scope > .jali-tab-more");
  const need = tabsExtent(el);
  const room = bar ? roomOf(bar, shown) : "";
  if (!more) {
    const over = need > el.clientWidth + 1;
    if (over) cameIn.current = room;
    return over;
  }
  // With it, the button's room is given back, so tabs that would fit without it let it go, instead of
  // overflowing for ever by its own width. That overstates the strip's room where the strip couldn't give the
  // button all of it (squeezed to its least, or to nothing): the button would go, the tabs overflow again, and it
  // would come back, for ever. So in the room it came in, it stays; a change of room (the pane resized, a tab
  // added, the fonts loaded) asks again.
  const freed = more.offsetWidth + (parseFloat(getComputedStyle(bar!).columnGap) || 0);
  return cameIn.current === room || need > el.clientWidth + freed + 1;
}

/** What the strip reads of the instance: a curated page, a tab dragged over it, the direction, the tab renamed. */
function useStripUi() {
  // A curated page, or an instance without a launcher: no "+" (its views come from the page's tabs).
  const page = useUi((s) => !!s.page);
  // A tab dragged over this strip: the line shows where it would go.
  const dropAt = useUi((s) => s.dnd?.tabAt, undefined, "live");
  const dir = useUi((s) => s.dir);
  const renaming = useUi((s) => s.renaming?.pane);
  return { page, dropAt, dir, renaming };
}

/**
 * The overflow button shows while the strip cannot hold its tabs, which scrolling does not change. Were it shown by
 * the count instead, scrolling every tab into view would hide it, the strip would widen, and that resize would
 * scroll back to the shown tab: a strip you could not scroll away from it. Measured again when what the strip lays
 * out changes (`laidOut`), not on every render (a resize of the frame is the observer's).
 */
function useOverflow(
  strip: Ref<HTMLDivElement>,
  bar: Ref<HTMLDivElement>,
  laidOut: string,
  dropAt: unknown,
  dir: unknown,
  renaming: unknown,
  page: boolean,
) {
  const [overflowing, setOverflowing] = useState(false);
  const [hiddenCount, setHiddenCount] = useState(0);
  // The count as last set: an unchanged count sets no state, as a functional update right after a commit renders the
  // strip again to find it unchanged.
  const counted = useRef(0);
  // The room (`roomOf`) the overflow button last came in, measured without it.
  const cameIn = useRef<string | null>(null);
  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    const shown = el.querySelector<HTMLElement>(SHOWN_TAB);
    const want = keepShownRoom(el, shown);
    let n = scrolledOut(el, "[data-tab]").length;
    const over = overflows(el, bar.current, shown, cameIn);
    setOverflowing(over);
    // Never "+0" on a strip that overflows by less than a tab's rounding.
    if (over) n = Math.max(n, 1);
    if (counted.current !== n) setHiddenCount((counted.current = n));
    if (bar.current) markShort(bar.current);
    // No fade while the shown tab fills the strip: it is shortened to fit, and a fade would hide its ×.
    fadeEdges(el, el, want >= el.clientWidth - 1);
  }, [strip, bar]);
  useIsomorphicLayoutEffect(() => {
    measure();
  }, [measure, laidOut, dropAt, dir, renaming, page, hiddenCount, overflowing]);
  return { overflowing, hiddenCount, measure };
}

/**
 * A strip that changes size (the header narrowed, a title grew) shows its shown tab again, then counts. Once you have
 * scrolled it yourself it stays where you put it, until the pane is resized or another tab is shown: its own changes
 * (the overflow count, the shown tab shortened to fit) do not scroll it back.
 */
function useRevealOnResize(
  strip: Ref<HTMLDivElement>,
  bar: Ref<HTMLDivElement>,
  active: NodeId,
  measure: () => void,
) {
  // Where the strip was scrolled to by us (revealing the shown tab), so a scroll elsewhere is known to be yours.
  const placed = useRef<number | null>(null);
  const onScroll = () => {
    const el = strip.current;
    if (el && placed.current !== null && Math.abs(el.scrollLeft - placed.current) > 1)
      placed.current = null;
    measure();
  };
  // The bar's width as last revealed for: the pane's size, which the overflow button and the count inside the strip
  // do not change.
  const barWidth = useRef(0);
  useEffect(() => {
    const el = strip.current;
    if (!el) return undefined;
    placed.current = el.scrollLeft;
    const resized = () => {
      const w = bar.current?.clientWidth ?? 0;
      if (placed.current !== null || w !== barWidth.current) {
        revealTab(el.querySelector<HTMLDivElement>(SHOWN_TAB));
        placed.current = el.scrollLeft;
        barWidth.current = w;
      }
      measure();
    };
    const item = el.querySelector(SHOWN_TAB)?.parentElement;
    const off = observeResize(el, resized);
    const offItem = item && observeResize(item, resized);
    return () => {
      off();
      offItem?.();
    };
  }, [active, strip, bar, measure]);
  return onScroll;
}

/** The pinned tabs, before the part that scrolls. */
function PinnedTabs(props: { tabs: Tab[]; render: (tab: Tab) => ReactNode; indicator: ReactNode }) {
  if (!props.tabs.length) return null;
  return (
    <div className="jali-tabs-pinned">
      {props.tabs.map(props.render)}
      {props.indicator}
    </div>
  );
}

/** The "N folded" chip and the "+N" of a strip that overflows. */
function Overflows(props: {
  store: JaliStore;
  group: NonNullable<Frame["group"]>;
  mine: Tab[];
  folded: Tab[];
  foldedAway: Tab[];
  overflowing: boolean;
  hiddenCount: number;
}) {
  const { group, foldedAway } = props;
  const choose = (id: NodeId) => props.store.actions.setActiveTab(group.id, id);
  return (
    <>
      {foldedAway.length ? (
        <TabOverflow folded tabs={foldedAway} active={group.active} onChoose={choose} />
      ) : null}
      {props.overflowing ? (
        <TabOverflow
          tabs={[...props.mine, ...props.folded, ...foldedAway]}
          active={group.active}
          hiddenCount={props.hiddenCount}
          onChoose={choose}
        />
      ) : null}
    </>
  );
}

/** The "+": none without a launcher kind (there is nothing to open in the new tab), nor where the tab doesn't allow
 *  `open`. */
function NewTab(props: { store: JaliStore; active: NodeId; page: boolean }) {
  const icon = useJaliIcons();
  const { store, active } = props;
  const tw = store.messages.tabs;
  const allowed = useCan("newTab", active).ok;
  if (props.page || !allowed) return null;
  return (
    <button
      type="button"
      className="jali-tab-add"
      aria-label={tw.newTab}
      title={tw.newTabTip}
      onClick={(e) => {
        e.stopPropagation();
        store.actions.newTab(active);
      }}
    >
      <icon.newTab {...ICON.tab} aria-hidden />
    </button>
  );
}

/** A group's tabs. `owner` is the frame showing the group: the active tab's title labels its region. */
export function TabStrip({ group, owner }: { group: NonNullable<Frame["group"]>; owner: NodeId }) {
  const store = useStore();
  const { page, dropAt, dir, renaming } = useStripUi();
  // Made by you first, made by the layout (folded) after a hairline: the second kind returns by itself. Each tab hears
  // what its own pane reports (TabItem); the strip renders again for none of it.
  const {
    listed: tabs,
    mine,
    pinned,
    scrolling,
    shownFolded: folded,
    foldedAway,
    activeIn,
  } = tabGroups(group, page);

  const strip = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  // A tab's menu: focus goes back to its tab as it closes.
  const menu = useMenu<PaneMenuAt>((at) =>
    bar.current ? store.dom.port.tab(bar.current, at.pane) : null,
  );
  const laidOut = `${group.active} ${tabs.map((t) => `${t.node.id}:${+!!t.node.pinned}${+t.tucked}${+t.folded}`)}`;
  const { overflowing, hiddenCount, measure } = useOverflow(
    strip,
    bar,
    laidOut,
    dropAt,
    dir,
    renaming,
    page,
  );
  const onScroll = useRevealOnResize(strip, bar, group.active, measure);
  // ← → Home End move focus along the tabs; Enter, Space or a click shows one (APG tabs, manual activation).
  const tabKeys = useRovingKeys();

  const renderTab = (tab: Tab) => (
    <TabItem
      key={tab.node.id}
      tab={tab}
      group={group.id}
      active={tab.node.id === group.active}
      owner={owner}
      renaming={renaming === tab.node.id}
      drop={dropAt?.tab === tab.node.id ? dropAt.side : undefined}
      dir={dir}
      reveal={revealTab}
      onMenu={menu.open}
      onLaidOut={measure}
    />
  );

  // One underline per strip, in the part that holds the shown tab; none while it is renamed.
  const indicator = <TabIndicator active={group.active} hidden={renaming === group.active} />;

  return (
    <div className="jali-tabbar" ref={bar}>
      <div
        className="jali-tablist"
        role="tablist"
        aria-label={store.messages.tabs.listLabel(mine.length + folded.length)}
        onKeyDown={tabKeys}
      >
        <PinnedTabs
          tabs={pinned}
          render={renderTab}
          indicator={activeIn === "pinned" ? indicator : null}
        />
        <div className="jali-tabs" ref={strip} onScroll={onScroll}>
          {scrolling.map(renderTab)}
          {folded.length && mine.length ? <span className="jali-tab-sep" aria-hidden /> : null}
          {folded.map(renderTab)}
          {activeIn === "scrolling" ? indicator : null}
        </div>
      </div>
      {menu.at ? <PaneMenu at={menu.at} onClose={menu.close} /> : null}
      <Overflows
        store={store}
        group={group}
        mine={mine}
        folded={folded}
        foldedAway={foldedAway}
        overflowing={overflowing}
        hiddenCount={hiddenCount}
      />
      <NewTab store={store} active={group.active} page={page} />
    </div>
  );
}
