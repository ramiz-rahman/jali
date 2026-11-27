import { own, cssString, flashTab, observeResize, scrolledFromStart } from "@jali/core/adapter";
import type { PaneActivity } from "@jali/core";
import type { Model, TuckedEntry } from "@jali/core/adapter";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useJaliIcons } from "../icons/context";

import { useJaliShortcut } from "../commands/react";
import { useRovingKeys } from "../a11y/roving";
import { Menu, type MenuAt } from "../a11y/Menu";
import { Activity, shelfActivity } from "../pane/Activity";
import { KindIcon } from "../pane/icons";
import { UnsavedMark } from "../pane/Unsaved";
import {
  InstanceScope,
  shallow,
  useActions,
  useEntriesOf,
  useMessages,
  useModelValue,
  useStore,
} from "../state/react";
import { ICON } from "../icons/sized";
import { useLandmarkName } from "../a11y/landmark";

function label(m: Model, it: TuckedEntry, a: PaneActivity | undefined) {
  const node = m.pane(it.paneId);
  const title = m.title(it.paneId);
  const home = m.title(it.homeId);
  return { node, title, home, state: shelfActivity(a)?.state ?? "idle" };
}

/**
 * The shelf: the panes you tucked, as chips by home. Renders nothing unless something is tucked. Folded panes (the
 * layout's, for want of room) are not here: they wait behind their strip's "N folded" chip, so what you put away and
 * what the layout put away never look the same.
 */

export function Shelf() {
  return (
    <InstanceScope>
      <ShelfBar />
    </InstanceScope>
  );
}

/**
 * What it lists: the tucked panes (the model keeps the list until the layout changes), and their names and their
 * homes'. It renders again when one of those changes, never for another pane's title; the model is read as it renders.
 * And what its chips' panes report: unsaved marks, what they are doing, data-* attributes.
 */
function useShelfItems() {
  const tuckedItems = useModelValue((m) => m.shelf);
  const names = useModelValue(
    (m) => m.shelf.flatMap((it) => [m.title(it.paneId), m.title(it.homeId)]),
    shallow,
  );
  const chips = tuckedItems.map((it) => it.paneId);
  const unsaved = useEntriesOf((s) => s.unsaved, chips);
  const activity = useEntriesOf((s) => s.activity, chips);
  const marks = useEntriesOf((s) => s.paneAttributes, chips);
  return { tuckedItems, names, unsaved, activity, marks };
}

/** The shelf's actions, words and the put back command's keys. */
function useShelfWords() {
  const actions = useActions();
  const words = useMessages();
  const putBackKeys = useJaliShortcut("pane.putBack");
  return { actions, words, putBackKeys };
}

/** The chip with the tab stop, the +N list (chips scrolled out of view), and the elements they are measured in. */
function useShelfState() {
  const [focusId, setFocusId] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const shownOut = useRef<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  return { focusId, setFocusId, menu, setMenu, hiddenIds, setHiddenIds, shownOut, scroller, bar };
}

/** The chips by home, in the order they were tucked. */
function useGroups(tuckedItems: TuckedEntry[]) {
  return useMemo(() => {
    const byHome = new Map<string, TuckedEntry[]>();
    for (const it of tuckedItems) byHome.set(it.homeId, [...(byHome.get(it.homeId) ?? []), it]);
    return [...byHome.entries()];
  }, [tuckedItems]);
}

/** Chips past the start (left, or right when the shelf reads right to left) and past the end fade their edges. */
function fadeEdges(sc: HTMLElement, b: HTMLElement) {
  const { pos, max, rtl } = scrolledFromStart(sc);
  b.toggleAttribute(rtl ? "data-fade-r" : "data-fade-l", pos > 1);
  b.toggleAttribute(rtl ? "data-fade-l" : "data-fade-r", pos < max - 1);
}

/** The chips scrolled out of view. */
function chipsOut(sc: HTMLElement): string[] {
  const box = sc.getBoundingClientRect();
  const out: string[] = [];
  sc.querySelectorAll<HTMLElement>("[data-chip]").forEach((c) => {
    const cr = c.getBoundingClientRect();
    if (cr.left < box.left - 1 || cr.right > box.right + 1) out.push(c.dataset.chip!);
  });
  return out;
}

/**
 * Fade edges and the +N list: chips scrolled out of view. Measured again when what its chips show changes (and so
 * their widths), or the +N list comes or goes beside them, not on every render (`shown`); the scroller's own size is
 * the observer's, and its scroll position the scroll event's.
 */
function useShelfMeasure(
  s: ReturnType<typeof useShelfState>,
  shown: unknown[],
  count: number,
): () => void {
  const { scroller, bar, shownOut, setHiddenIds } = s;
  const measure = () => {
    const sc = scroller.current,
      b = bar.current;
    if (!sc || !b) return;
    fadeEdges(sc, b);
    const out = chipsOut(sc);
    // Set only when it changed: a functional update right after a commit renders the shelf again to find it the same.
    if (!shallow(shownOut.current, out)) {
      shownOut.current = out;
      setHiddenIds(out);
    }
  };
  // Measures again when the shown items or the hidden ones change; the rest are refs and a setter.
  // oxlint-disable-next-line react/exhaustive-deps
  useIsomorphicLayoutEffect(measure, [...shown, s.hiddenIds]);
  useEffect(() => {
    const sc = scroller.current;
    return sc ? observeResize(sc, measure) : undefined;
    // Observes again when the count changes; the scroller is a ref.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [count]);
  return measure;
}

/** The +N button, and focus back to it when its list closes. */
function useMoreButton(setMenu: (at: MenuAt | null) => void) {
  const more = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback((refocus: boolean) => {
    setMenu(null);
    if (refocus) more.current?.focus();
    // Made once: setMenu is a state setter.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);
  return { more, closeMenu };
}

/** The +N button and its list of the chips scrolled out of view. */
function ShelfMore(props: {
  m: Model;
  hidden: TuckedEntry[];
  menu: MenuAt | null;
  setMenu: (at: MenuAt | null | ((v: MenuAt | null) => MenuAt | null)) => void;
  // As useRef gives it: React 18's types and 19's differ on whether `current` may be null.
  more: ReturnType<typeof useMoreButton>["more"];
  closeMenu: (refocus: boolean) => void;
  activity: ReturnType<typeof useShelfItems>["activity"];
  marks: ReturnType<typeof useShelfItems>["marks"];
  t: ReturnType<typeof useMessages>["shelf"];
  reveal: (it: TuckedEntry) => void;
}) {
  const { m, hidden, menu, setMenu, more, activity, marks, t } = props;
  return (
    <>
      {hidden.length ? (
        <button
          type="button"
          ref={more}
          className="jali-shelf-more"
          aria-haspopup="menu"
          aria-expanded={!!menu}
          aria-label={t.more(hidden.length)}
          onClick={(e) => {
            // In the instance's layer, so a status bar that clips its content can't clip the list; it opens from the
            // button, above it where there is no room below.
            const r = e.currentTarget.getBoundingClientRect();
            const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
            setMenu((v) =>
              v ? null : { x: rtl ? r.right : r.left, y: r.bottom + 4, lift: r.height + 8 },
            );
          }}
        >
          {t.moreCount(hidden.length)}
        </button>
      ) : null}
      {menu ? (
        <Menu
          at={menu}
          className="jali-shelf-menu"
          aria-label={t.menuMore}
          onClose={props.closeMenu}
          trigger={more}
        >
          {hidden.map((it) => {
            const L = label(m, it, own(activity, it.paneId));
            return (
              <button
                type="button"
                {...own(marks, it.paneId)}
                className="jali-shelf-menu-item"
                role="menuitem"
                tabIndex={-1}
                key={it.paneId}
                onClick={() => {
                  setMenu(null);
                  props.reveal(it);
                }}
              >
                {L.node ? <KindIcon kind={L.node.ref.kind} {...ICON.menu} /> : null}
                <span className="jali-shelf-chip-title">{L.title}</span>
                <Activity activity={own(activity, it.paneId)} shape />
                <small>{t.where(false, L.home)}</small>
              </button>
            );
          })}
        </Menu>
      ) : null}
    </>
  );
}

function ShelfBar() {
  const icon = useJaliIcons();
  const store = useStore();
  const landmarkName = useLandmarkName();
  const { tuckedItems, names, unsaved, activity, marks } = useShelfItems();
  const m = store.model();
  const items = tuckedItems;
  const { actions, words, putBackKeys } = useShelfWords();
  const t = words.shelf;
  const doReveal = (it: TuckedEntry) => {
    actions.reveal(it.paneId);
    flashTab(store.dom, it.paneId);
  };
  const state = useShelfState();
  const { focusId, setFocusId, menu, setMenu, hiddenIds, scroller, bar } = state;

  const groups = useGroups(tuckedItems);
  // ← → Home End along the chips, in the order on screen.
  const roving = useRovingKeys(
    () => [...(scroller.current?.querySelectorAll<HTMLElement>(".jali-shelf-chip-main") ?? [])],
    (el) => focusChip(el.closest<HTMLElement>("[data-chip]")!.dataset.chip!),
  );
  // Keyboard order is the order on screen (grouped by home), not the store's order.
  const ids = groups.flatMap(([, list]) => list.map((i) => i.paneId));
  const tab = focusId && ids.includes(focusId) ? focusId : ids[0];

  const measure = useShelfMeasure(
    state,
    [tuckedItems, names, unsaved, activity, marks, words, icon],
    items.length,
  );
  const { more, closeMenu } = useMoreButton(setMenu);

  if (!items.length) return null;

  const focusChip = (id: string) => {
    setFocusId(id);
    requestAnimationFrame(() => {
      const el = scroller.current?.querySelector<HTMLElement>(
        `[data-chip=${cssString(id)}] .jali-shelf-chip-main`,
      );
      el?.focus();
      el?.scrollIntoView({ inline: "nearest", block: "nearest" });
    });
  };
  const onKey = (e: KeyboardEvent) => {
    roving(e);
    const cur = (e.target as HTMLElement).closest<HTMLElement>("[data-chip]")?.dataset.chip;
    if (!cur || e.defaultPrevented) return;
    const i = ids.indexOf(cur);
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      const next = ids[i + 1] ?? ids[i - 1];
      actions.putBack(cur);
      if (next) setFocusId(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const it = items.find((x) => x.paneId === cur);
      if (it) doReveal(it);
    }
  };

  const chip = (it: TuckedEntry) => {
    const L = label(m, it, own(activity, it.paneId));
    const dirty = !!own(unsaved, it.paneId);
    const description = dirty ? words.pane.unsaved : "";
    return (
      <div
        {...own(marks, it.paneId)}
        className="jali-shelf-chip"
        data-chip={it.paneId}
        data-reason={it.reason}
        data-activity={L.state}
        data-unsaved={dirty || undefined}
        key={it.paneId}
        // The middle button closes the pane, as on a tab.
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        onAuxClick={(e) => {
          if (e.button !== 1) return;
          e.preventDefault();
          actions.close(it.paneId);
        }}
      >
        <button
          type="button"
          className="jali-shelf-chip-main"
          tabIndex={it.paneId === tab ? 0 : -1}
          aria-label={t.chip({
            pane: L.title,
            home: L.home,
            reason: it.reason,
            activity: own(activity, it.paneId),
          })}
          aria-description={description || undefined}
          title={t.chipTip(L.title, L.home)}
          onFocus={() => setFocusId(it.paneId)}
          onClick={() => doReveal(it)}
        >
          {L.node ? <KindIcon kind={L.node.ref.kind} {...ICON.shelf} /> : null}
          <span className="jali-shelf-chip-title">{L.title}</span>
          {dirty ? <UnsavedMark /> : null}
          <Activity activity={own(activity, it.paneId)} shape />
        </button>
        <button
          type="button"
          className="jali-shelf-chip-put"
          tabIndex={-1}
          aria-label={t.putBack(L.title)}
          title={words.keys.withKeys(t.putBackTip, putBackKeys)}
          onClick={() => actions.putBack(it.paneId)}
        >
          <icon.putBack {...ICON.shelf} aria-hidden />
        </button>
      </div>
    );
  };

  return (
    <div
      className="jali-shelf"
      role="region"
      aria-label={landmarkName(t.label)}
      tabIndex={-1}
      data-shelf
    >
      <div className="jali-shelf-bar" ref={bar}>
        <span className="jali-shelf-fade jali-shelf-fade-l" aria-hidden />
        <div
          className="jali-shelf-scroll"
          ref={scroller}
          role="toolbar"
          aria-label={t.toolbar}
          aria-orientation="horizontal"
          onKeyDown={onKey}
          onScroll={measure}
        >
          {groups.map(([home, list]) => (
            <div
              className="jali-shelf-group"
              role="group"
              aria-label={t.behind(m.title(home))}
              key={home}
            >
              <span className="jali-shelf-home">{t.behindHeading(m.title(home))}</span>
              {list.map(chip)}
            </div>
          ))}
        </div>
        <span className="jali-shelf-fade jali-shelf-fade-r" aria-hidden />
      </div>
      <ShelfMore
        m={m}
        hidden={items.filter((i) => hiddenIds.includes(i.paneId))}
        menu={menu}
        setMenu={setMenu}
        more={more}
        closeMenu={closeMenu}
        activity={activity}
        marks={marks}
        t={t}
        reveal={doReveal}
      />
    </div>
  );
}
