/**
 * The shelf: the panes you tucked, as chips grouped by the pane each is behind, with a +N list of the chips scrolled
 * out of view. Folded panes (the layout's, for want of room) are not here: they wait behind their strip's "N folded"
 * chip, so what you put away and what the layout put away never look the same.
 */
import { cssString, flashTab, observeResize, shelfEn } from "@jali/core/adapter";
import type { Messages, NodeId, PaneNode } from "@jali/core";
import type { JaliStore, TuckedEntry } from "@jali/core/adapter";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useJaliIcons } from "../icons/context";
import { useJaliShortcut } from "../state/hooks";
import { scoped, useStore } from "../state/context";
import { shallow, useModelValue } from "../state/select";
import { useRovingKeys } from "../a11y/roving";
import { Menu, menuAt, useMenu } from "../a11y/Menu";
import { useLandmarkName } from "../a11y/landmark";
import { shelfActivity } from "../pane/Activity";
import { PaneIcon, PaneMarks, usePaneFaces, type PaneFace } from "../pane/face";
import { fadeEdges, scrolledOut } from "../dom/scroll";
import { ICON } from "../icons/sized";

/** A chip: the tucked pane, its face, and the title of the pane it is behind. */
interface Chip {
  it: TuckedEntry;
  node: PaneNode;
  face: PaneFace;
  home: string;
}

/**
 * The chips by home, in the order they were tucked (the model keeps the list until the layout changes), each with its
 * pane's face and its home's title. It renders again when one of those changes, never for another pane's.
 */
function useChips(): Chip[][] {
  const m = useStore().model();
  const tucked = useModelValue((x) => x.shelf);
  const homes = useModelValue((x) => x.shelf.map((it) => x.title(it.homeId)), shallow);
  const faceOf = usePaneFaces(tucked.map((it) => it.paneId));
  return useMemo(() => {
    const byHome = new Map<NodeId, Chip[]>();
    tucked.forEach((it, i) => {
      const node = m.pane(it.paneId);
      if (!node) return;
      const chip = { it, node, face: faceOf(node), home: homes[i]! };
      byHome.set(it.homeId, [...(byHome.get(it.homeId) ?? []), chip]);
    });
    return [...byHome.values()];
    // The model is read as it is when what the shelf shows changes.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [tucked, homes, faceOf]);
}

/**
 * The chips scrolled out of view, for the +N list, and the edge fades. Measured again when what the chips show changes
 * (and so their widths), or the +N list comes or goes beside them, not on every render; the scroller's own size is the
 * observer's, and its scroll position the scroll event's (`measure`).
 */
function useScrolledOut(
  scroller: RefObject<HTMLDivElement | null>,
  bar: RefObject<HTMLDivElement | null>,
  shown: readonly [groups: Chip[][], ...rest: unknown[]],
) {
  const [out, setOut] = useState<string[]>([]);
  const last = useRef<string[]>([]);
  const measure = () => {
    const sc = scroller.current,
      b = bar.current;
    if (!sc || !b) return;
    // Chips past the start (left, or right when the shelf reads right to left) and past the end fade their edges.
    fadeEdges(sc, b);
    const now = scrolledOut(sc, "[data-chip]").map((c) => c.dataset.chip!);
    // Set only when it changed: a functional update right after a commit renders the shelf again to find it the same.
    if (!shallow(last.current, now)) setOut((last.current = now));
  };
  // Measures again when the shown chips or the hidden ones change; the rest are refs and a setter.
  // oxlint-disable-next-line react/exhaustive-deps
  useIsomorphicLayoutEffect(measure, [...shown, out]);
  const some = shown[0].length > 0;
  useEffect(() => {
    const sc = scroller.current;
    return sc ? observeResize(sc, measure) : undefined;
    // Observes once there are chips to measure; the scroller is a ref.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [some]);
  return { out, measure };
}

/** Reveals the chip's pane where it was tucked, and lights its tab up. */
const useReveal = () => {
  const store = useStore();
  return (id: NodeId) => {
    store.actions.reveal(id);
    flashTab(store.dom, id);
  };
};

/** The shelf's words: English defaults, with any `createJali({ messages: { shelf } })` overrides over them. */
const shelfWords = (store: JaliStore): Messages["shelf"] =>
  store.messages.shelf ? { ...shelfEn.shelf, ...store.messages.shelf } : shelfEn.shelf;

/** One chip: its name (a click reveals the pane) and its put back. `tabStop`: the chip the toolbar's Tab lands on. */
function ShelfChip({ chip, tabStop, onFocus }: { chip: Chip; tabStop: boolean; onFocus(): void }) {
  const icon = useJaliIcons();
  const store = useStore();
  const reveal = useReveal();
  const putBackKeys = useJaliShortcut("pane.putBack");
  const { it, node, face, home } = chip;
  const t = shelfWords(store);
  const id = it.paneId;
  return (
    <div
      {...face.attributes}
      className="jali-shelf-chip"
      data-chip={id}
      data-reason={it.reason}
      data-activity={shelfActivity(face.activity)?.state ?? "idle"}
      data-unsaved={!!face.unsaved || undefined}
      // The middle button closes the pane, as on a tab.
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      onAuxClick={(e) => {
        if (e.button !== 1) return;
        e.preventDefault();
        store.actions.close(id);
      }}
    >
      <button
        type="button"
        className="jali-shelf-chip-main"
        tabIndex={tabStop ? 0 : -1}
        aria-label={t.chip({ pane: face.title, home, reason: it.reason, activity: face.activity })}
        aria-description={face.unsaved ? store.messages.pane.unsaved : undefined}
        title={t.chipTip(face.title, home)}
        onFocus={onFocus}
        onClick={() => reveal(id)}
      >
        <PaneIcon node={node} at="shelf" />
        <span className="jali-shelf-chip-title">{face.title}</span>
        <PaneMarks face={face} shape />
      </button>
      <button
        type="button"
        className="jali-shelf-chip-put"
        tabIndex={-1}
        aria-label={t.putBack(face.title)}
        title={store.messages.keys.withKeys(t.putBackTip, putBackKeys)}
        onClick={() => store.actions.putBack(id)}
      >
        <icon.putBack {...ICON.shelf} aria-hidden />
      </button>
    </div>
  );
}

/** The +N button and its list of the chips scrolled out of view, in the instance's layer, so a status bar that clips
 *  its content can't clip the list. It opens from the button, above it where there is no room below. */
function ShelfMore({ hidden }: { hidden: Chip[] }) {
  const t = shelfWords(useStore());
  const reveal = useReveal();
  // Focus goes back to the button as the list closes.
  const menu = useMenu();
  if (!hidden.length && !menu.at) return null;
  return (
    <>
      {hidden.length ? (
        <button
          type="button"
          className="jali-shelf-more"
          aria-haspopup="menu"
          aria-expanded={!!menu.at}
          aria-label={t.more(hidden.length)}
          onClick={(e) => {
            const el = e.currentTarget;
            const dir = getComputedStyle(el).direction === "rtl" ? "rtl" : "ltr";
            if (menu.at) menu.close(false);
            else menu.open(menuAt(el, dir, { gap: 4, lift: true }), el);
          }}
        >
          {t.moreCount(hidden.length)}
        </button>
      ) : null}
      {menu.at ? (
        <Menu
          at={menu.at}
          className="jali-shelf-menu"
          aria-label={t.menuMore}
          onClose={menu.close}
          trigger={menu.trigger}
        >
          {hidden.map(({ it, node, face, home }) => (
            <button
              type="button"
              {...face.attributes}
              className="jali-shelf-menu-item"
              role="menuitem"
              tabIndex={-1}
              key={it.paneId}
              onClick={() => {
                menu.close(false);
                reveal(it.paneId);
              }}
            >
              <PaneIcon node={node} at="menu" />
              <span className="jali-shelf-chip-title">{face.title}</span>
              <PaneMarks face={{ unsaved: undefined, activity: face.activity }} shape />
              <small>{t.where(false, home)}</small>
            </button>
          ))}
        </Menu>
      ) : null}
    </>
  );
}

/** The chips' keys, besides the arrows: Shift+Enter puts the pane back, Enter or Space reveals it. */
function useChipKeys(ids: NodeId[], setFocus: (id: NodeId) => void) {
  const store = useStore();
  const reveal = useReveal();
  return (e: KeyboardEvent) => {
    const cur = (e.target as HTMLElement).closest<HTMLElement>("[data-chip]")?.dataset.chip;
    if (!cur || e.defaultPrevented) return;
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      const i = ids.indexOf(cur);
      const next = ids[i + 1] ?? ids[i - 1];
      store.actions.putBack(cur);
      if (next) setFocus(next);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      reveal(cur);
    }
  };
}

function ShelfBar() {
  const store = useStore();
  const icon = useJaliIcons();
  const landmarkName = useLandmarkName();
  const t = shelfWords(store);
  const groups = useChips();
  const chips = groups.flat();
  // Keyboard order is the order on screen (grouped by home), not the store's order.
  const ids = chips.map((c) => c.it.paneId);
  const [focusId, setFocusId] = useState<string | null>(null);
  const tabStop = focusId && ids.includes(focusId) ? focusId : ids[0];
  const scroller = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { out, measure } = useScrolledOut(scroller, bar, [groups, store.messages, icon]);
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
  // ← → Home End along the chips, in the order on screen.
  const roving = useRovingKeys(
    () => [...(scroller.current?.querySelectorAll<HTMLElement>(".jali-shelf-chip-main") ?? [])],
    (el) => focusChip(el.closest<HTMLElement>("[data-chip]")!.dataset.chip!),
  );
  const chipKeys = useChipKeys(ids, setFocusId);
  if (!chips.length) return null;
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
          onKeyDown={(e) => {
            roving(e);
            chipKeys(e);
          }}
          onScroll={measure}
        >
          {groups.map((list) => (
            <div
              className="jali-shelf-group"
              role="group"
              aria-label={t.behind(list[0]!.home)}
              key={list[0]!.it.homeId}
            >
              <span className="jali-shelf-home">{t.behindHeading(list[0]!.home)}</span>
              {list.map((c) => (
                <ShelfChip
                  key={c.it.paneId}
                  chip={c}
                  tabStop={c.it.paneId === tabStop}
                  onFocus={() => setFocusId(c.it.paneId)}
                />
              ))}
            </div>
          ))}
        </div>
        <span className="jali-shelf-fade jali-shelf-fade-r" aria-hidden />
      </div>
      <ShelfMore hidden={chips.filter((c) => out.includes(c.it.paneId))} />
    </div>
  );
}

/** The shelf, for the host to place (usually in a status line). Renders nothing unless something is tucked. */
export const Shelf = /* @__PURE__ */ scoped(ShelfBar);
