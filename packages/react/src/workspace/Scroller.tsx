import { reducedMotion } from "./motion";
/**
 * Rows that scroll sideways (`row({ scroll: "x" }, …)`, docs/research/scrolling-rows.md), on screen.
 *
 * Each strip is a real scrolling element at its window, and its panes and dividers are drawn inside it at their
 * place along its content. So the browser does the scrolling, on the compositor: a sideways swipe, Shift and the
 * wheel, momentum and snapping cost no React and no layout work while they run. Jali only hears where the strip has
 * come to rest, once it rests, and keeps it in the view state (`view.scroll`), where drag hit-tests and pausing read
 * it. The scrollbar thumb and the edge fades follow the scroll straight on the DOM.
 *
 * The content box starts at the layout's left edge (shifted back by the strip's x), so a pane's place inside it
 * is its place in the layout, unscrolled: what a divider drag writes onto the DOM as it goes.
 */
import { own, layout as core, type ModelGeometry, type ScrollerBox } from "@jali/core/adapter";
import {
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useGeometry, useUi } from "../state/select";
import { useStore } from "../state/context";
import { STRIP_VIEWPORT } from "../dom/port";

type Store = ReturnType<typeof useStore>;

// Right to left the content starts at its right end: Jali's offset counts from there, the browser's from the left.
const fromDom = (left: number, max: number, rtl: boolean) => (rtl ? max - left : left);
const toDom = (offset: number, max: number, rtl: boolean) => (rtl ? max - offset : offset);

/** The thumb and fades, written straight onto the DOM from where the strip is now. */
function paintStrip(
  el: HTMLDivElement | null,
  thumb: HTMLDivElement | null,
  width: number,
  contentWidth: number,
  max: number,
) {
  if (!el) return;
  const left = el.scrollLeft;
  if (thumb && max > 0) {
    const w = Math.max(40, (width * width) / contentWidth);
    thumb.style.width = `${w}px`;
    thumb.style.transform = `translateX(${(left / max) * (width - w)}px)`;
  }
  const host = el.parentElement!;
  host.toggleAttribute("data-more-left", max > 0 && left > 1);
  host.toggleAttribute("data-more-right", max > 0 && left < max - 1);
}

/**
 * A row that scrolls: its window, the content inside it that the browser scrolls, and its own chrome. `children` are
 * its pane frames and its dividers.
 */
export function Strip({
  strip: s,
  zoomed,
  children,
}: {
  strip: ScrollerBox;
  zoomed: boolean;
  children: ReactNode;
}) {
  const store = useStore();
  const rtl = useUi((st) => st.dir) === "rtl";
  const view = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const max = core.maxOffset(s);
  const geometry = useRef({ s, max, rtl });
  geometry.current = { s, max, rtl };

  // Where the strip comes to rest goes to the view state, once it rests (scrollend, or 120ms after the last step):
  // telling Jali on every frame would rebuild the model, and re-render every pane that reads it, while the browser
  // is trying to scroll. The thumb and fades follow every frame, on the DOM.
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    let timer = 0;
    const settle = () => {
      clearTimeout(timer);
      timer = 0;
      const { s, max, rtl } = geometry.current;
      // Into the view state and the link (history replaced): a reload or a shared link reopens here.
      store.actions.setScroll(s.id, fromDom(el.scrollLeft, max, rtl));
    };
    const onScroll = () => {
      const { s, max } = geometry.current;
      paintStrip(view.current, thumb.current, s.rect.width, s.contentWidth, max);
      clearTimeout(timer);
      timer = window.setTimeout(settle, 120);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scrollend", settle);
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("scrollend", settle);
      clearTimeout(timer);
    };
  }, [store]);

  // The other way: an offset Jali set (a link, a maximised pane put back) moves the element there.
  const offset = useUi((st) => core.clampOffset(s, own(st.view.scroll, s.id) ?? 0));
  useIsomorphicLayoutEffect(() => {
    const el = view.current;
    if (!el || zoomed) return;
    const target = toDom(offset, max, rtl);
    if (Math.abs(el.scrollLeft - target) > 1) el.scrollLeft = target;
    paintStrip(el, thumb.current, s.rect.width, s.contentWidth, max);
  }, [offset, zoomed, max, s.rect.width, s.contentWidth, rtl]);

  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = view.current;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const t = e.currentTarget;
    t.setPointerCapture(e.pointerId);
    const x0 = e.clientX,
      l0 = el.scrollLeft;
    const perPx = max / Math.max(1, s.rect.width - t.offsetWidth);
    const move = (ev: PointerEvent) => {
      el.scrollLeft = l0 + (ev.clientX - x0) * perPx;
    };
    const up = () => {
      t.removeEventListener("pointermove", move);
      t.removeEventListener("pointerup", up);
      t.removeEventListener("pointercancel", up);
    };
    t.addEventListener("pointermove", move);
    t.addEventListener("pointerup", up);
    t.addEventListener("pointercancel", up);
  };
  // A press on the track pages towards it, most of a window at a time.
  const page = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = view.current;
    if (!el || e.target !== e.currentTarget || !thumb.current) return;
    const t = thumb.current.getBoundingClientRect();
    const dir = e.clientX < t.left ? -1 : e.clientX > t.right ? 1 : 0;
    el.scrollBy({ left: dir * s.rect.width * 0.85, behavior: reducedMotion() ? "auto" : "smooth" });
  };

  const box: CSSProperties = {
    left: s.rect.x,
    top: s.rect.y,
    width: s.rect.width,
    height: s.rect.height,
  };
  return (
    <div className="jali-strip" data-strip={s.id} data-zoomed={zoomed || undefined} style={box}>
      <div ref={view} className={STRIP_VIEWPORT} data-strip-viewport={s.id}>
        <div
          className="jali-strip-content"
          dir={rtl ? "rtl" : undefined}
          style={{
            left: -s.rect.x,
            top: -s.rect.y,
            width: s.rect.x + s.contentWidth,
            height: s.rect.y + s.rect.height,
          }}
        >
          {children}
        </div>
      </div>
      {max > 0 && !zoomed ? (
        <>
          <div className="jali-strip-fade" data-edge="left" aria-hidden />
          <div className="jali-strip-fade" data-edge="right" aria-hidden />
          <div className="jali-strip-track" onPointerDown={page} aria-hidden>
            <div ref={thumb} className="jali-strip-thumb" onPointerDown={drag} />
          </div>
        </>
      ) : null}
    </div>
  );
}

type Rect = ScrollerBox["rect"];
type Joined = { strip: ScrollerBox; id: string };

/** A pane in a strip now that the strip didn't hold last time: it has just joined it. */
function joinedPane(m: ModelGeometry, seen: Map<string, ReadonlySet<string>>) {
  let joined: Joined | undefined;
  for (const strip of m.content.scrollers) {
    const was = seen.get(strip.id);
    if (was) for (const id of strip.paneIds) if (!was.has(id)) joined = { strip, id };
  }
  return joined;
}

/** A pane's box, if it is in the layout and not hidden. */
const boxOf = (m: ModelGeometry, id: string | undefined) =>
  id ? m.content.panes.find((b) => b.id === id && !b.hidden) : undefined;

/** The joined pane's rect, widened to take in the focused pane beside it when both fit in the strip. */
function joinedRect(
  m: ModelGeometry,
  strip: ScrollerBox,
  joined: Rect,
  focused: string | undefined,
) {
  const source = focused && strip.paneIds.includes(focused) ? boxOf(m, focused) : undefined;
  if (!source) return joined;
  const left = Math.min(joined.x, source.rect.x);
  const right = Math.max(joined.x + joined.width, source.rect.x + source.rect.width);
  return right - left <= strip.rect.width ? { ...joined, x: left, width: right - left } : joined;
}

/** What to show: the pane that joined (and the focused pane beside it, when both fit), else the focused pane. */
function stripTarget(m: ModelGeometry, focused: string | undefined, joined: Joined | undefined) {
  const joinedBox = joined ? boxOf(m, joined.id) : undefined;
  if (joined && joinedBox)
    return {
      s: joined.strip,
      rect: joinedRect(m, joined.strip, joinedBox.rect, focused),
      key: `joined ${joined.id}`,
    };
  const s = focused ? m.content.scrollers.find((x) => x.paneIds.includes(focused)) : undefined;
  return { s, rect: s ? boxOf(m, focused)?.rect : undefined, key: "focus" };
}

/** Scrolls the strip, gliding (at once with reduced motion), to show the rect with the least movement. */
function scrollToShow(store: Store, s: ScrollerBox, rect: Rect, dir: "ltr" | "rtl") {
  const now = own(store.get().view.scroll, s.id) ?? 0;
  const to = core.offsetToShow(s, rect, now, dir);
  if (Math.abs(to - now) < 1) return;
  const el = store.dom.pane(s.paneIds[0]!)?.closest<HTMLElement>(`.${STRIP_VIEWPORT}`);
  if (!el) return;
  el.scrollTo({
    left: dir === "rtl" ? core.maxOffset(s) - to : to,
    behavior: reducedMotion() ? "auto" : "smooth",
  });
}

/**
 * Focus brings the focused pane wholly into view in its strip, with the least movement: a click, F6, a link, an
 * undo. A pane that joins a strip (opened beside a pane in it, or dropped there) comes into view too, with the
 * focused pane when both fit, else on its own. The browser glides there (at once with reduced motion).
 */
export function useFocusIntoStrip(store: Store) {
  const m = useGeometry();
  const focused = useUi((s) => s.view.focused);
  const dir = useUi((s) => s.dir) === "rtl" ? "rtl" : "ltr";

  // The panes each strip held last time: a pane not among them has just joined it.
  const seen = useRef(new Map<string, ReadonlySet<string>>());
  const scrollers = m.content.scrollers;
  const joined = scrollers.length ? joinedPane(m, seen.current) : undefined;
  useEffect(() => {
    if (!scrollers.length && !seen.current.size) return;
    seen.current = new Map(scrollers.map((x) => [x.id, new Set(x.paneIds)]));
  });

  const { s, rect, key } = scrollers.length
    ? stripTarget(m, focused, joined)
    : { s: undefined, rect: undefined, key: "" };
  const targetRef = useRef<{ s: ScrollerBox | undefined; rect: Rect | undefined }>({
    s: undefined,
    rect: undefined,
  });
  targetRef.current = { s, rect };
  // Keyed on the strip's shape, not the model, which changes as the strip scrolls.
  const shape =
    s && rect ? `${key} ${s.id} ${s.rect.width} ${s.contentWidth} ${rect.x} ${rect.width}` : "";
  useEffect(() => {
    const { s: strip, rect: box } = targetRef.current;
    if (strip && box) scrollToShow(store, strip, box, dir);
  }, [store, focused, shape, dir]);
}
