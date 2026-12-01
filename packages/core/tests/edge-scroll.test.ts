/**
 * Edge scrolling (gestures/edge-scroll.ts) finds where the panes sit on the page, then scrolls the strip the pointer
 * is held at the edge of (issue #6). Before, it found that place only from a pane outside every strip, so a layout
 * that is all one strip never scrolled; and a hold that moved from one strip to another lost the first one's place.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { column, createJali, memoryStorage, pane, row } from "@jali/core";
import { edgeScroll, storeOf } from "@jali/core/adapter";
import { noDom } from "../src/dom/port";

const day = { kind: "day", title: "Day", params: { n: Number }, width: { min: 400 } };
const days = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) =>
    pane({ kind: "day", params: { n: from + i } }, { id: `d${from + i}` }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

/** An instance rendered by a fake adapter: a panes' box at (100, 50), and one scrolling element per strip. */
function setup(layout: Parameters<typeof createJali>[0]["layout"]) {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const jali = createJali({
    panes: [day],
    layout,
    storage: memoryStorage(),
    size: { width: 1000, height: 800 },
  });
  const store = storeOf(jali);
  const root = document.createElement("div");
  document.body.append(root);
  store.dom.attach(root);
  const box = document.createElement("div");
  box.getBoundingClientRect = () => ({ left: 100, top: 50, width: 1000, height: 800 }) as DOMRect;
  root.append(box);
  const scrollers = new Map<string, { scrollLeft: number }>();
  const stripOf = new Map<string, string>();
  for (const s of store.model().content.scrollers) {
    scrollers.set(s.id, { scrollLeft: 0 });
    for (const id of s.paneIds) stripOf.set(id, s.id);
  }
  for (const b of store.model().content.panes) {
    const el = document.createElement("div");
    el.id = `${store.dom.id}-pane-${b.id}`;
    el.dataset.pane = b.id;
    root.append(el);
  }
  store.dom.use({
    ...noDom,
    panes: () => box,
    stripScroller: (el) => (scrollers.get(stripOf.get(el.dataset.pane!)!) ?? null) as never,
  });
  const run = (n = 1) => {
    for (let i = 0; i < n && frames.length; i++) frames.shift()!(0);
  };
  return { jali, store, scrollers, run };
}

describe("edge scrolling", () => {
  it("scrolls a layout that is all one strip", () => {
    const t = setup(row({ id: "week", scroll: "x" }, ...days(1, 5)));
    const { inset } = t.store.env.spacing;
    const r = t.store.model().resolved.scrollers[0]!.rect;
    const edge = edgeScroll(t.jali);
    // Held a few px inside the strip's right edge, on the page.
    edge.move(100 + inset + r.x + r.width - 4, 50 + inset + r.y + 20);
    t.run(3);
    expect(t.scrollers.get("week")!.scrollLeft).toBeGreaterThan(0);
    edge.stop();
  });

  it("a hold that moves to another strip says where the first came to rest", () => {
    const t = setup(
      column(
        row({ id: "top", scroll: "x" }, ...days(1, 5)),
        row({ id: "low", scroll: "x" }, ...days(6, 10)),
      ),
    );
    const strips = t.store.model().resolved.scrollers;
    const [top, low] = [strips[0]!.rect, strips[1]!.rect];
    const { inset } = t.store.env.spacing;
    const edge = edgeScroll(t.jali);
    const at = (r: typeof top) => [100 + inset + r.x + r.width - 4, 50 + inset + r.y + 20] as const;
    edge.move(...at(top));
    t.run(2);
    const rested = t.scrollers.get("top")!.scrollLeft;
    expect(rested).toBeGreaterThan(0);
    edge.move(...at(low));
    t.run(1);
    expect(t.store.get().view.scroll?.top).toBe(Math.round(rested));
    edge.stop();
  });
});
