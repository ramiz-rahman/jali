/**
 * Render counts: the memoisation DECISIONS relies on (17 Nov, WP3: a keyboard resize re-renders only the frames either
 * side of the divider), held by tests. Each pane frame, pane body and divider layer is wrapped in a `<Profiler>` with
 * the component's own memo rule, so a count is a commit of that part of the tree: the component itself, or anything
 * inside it re-rendering from its own subscription (a frame's header actions, its tab strip). The workspace (`Panes`)
 * is counted by its calls of `frames`, which it makes once per render.
 */
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Profiler, useState, useSyncExternalStore, type ComponentType } from "react";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import {
  column,
  createJali,
  listCommands,
  memoryLocation,
  memoryStorage,
  row,
  tabs,
} from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, JaliView, Shelf, definePane, useJali } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

const counts = vi.hoisted(() => ({
  frame: [] as string[],
  body: [] as string[],
  panes: 0,
  dividers: 0,
  /** Commits of the parts outside a frame: `item:<pane>` (a switcher entry), `tabMenu`, `peek`, `shelf`, `confirm`. */
  chrome: [] as string[],
}));

/** The same component, memoised by the same rule, with a Profiler inside that counts its commits. */
const profiled = vi.hoisted(
  () =>
    (
      React: typeof import("react"),
      Original: unknown,
      count: (props: Record<string, unknown>) => void,
    ) => {
      const o = Original as {
        type?: ComponentType<object>;
        compare?: (a: object, b: object) => boolean;
      };
      const Inner = (o.type ?? Original) as ComponentType<object>;
      const Wrapped = (p: Record<string, unknown>) =>
        React.createElement(
          React.Profiler,
          { id: "count", onRender: () => count(p) },
          React.createElement(Inner, p),
        );
      return o.type ? React.memo(Wrapped, o.compare ?? undefined) : Wrapped;
    },
);

vi.mock("../src/pane/PaneFrame", async (original) => {
  const mod = await original<typeof import("../src/pane/PaneFrame")>();
  const React = await import("react");
  return {
    ...mod,
    PaneFrame: profiled(React, mod.PaneFrame, (p) =>
      counts.frame.push((p.frame as { node: { id: string } }).node.id),
    ),
  };
});
vi.mock("../src/pane/PaneBody", async (original) => {
  const mod = await original<typeof import("../src/pane/PaneBody")>();
  const React = await import("react");
  return {
    ...mod,
    PaneBody: profiled(React, mod.PaneBody, (p) => counts.body.push((p.node as { id: string }).id)),
  };
});
vi.mock("../src/dividers/DividerLayer", async (original) => {
  const mod = await original<typeof import("../src/dividers/DividerLayer")>();
  const React = await import("react");
  return { ...mod, DividerLayer: profiled(React, mod.DividerLayer, () => counts.dividers++) };
});
vi.mock("../src/switcher/SwitcherItem", async (original) => {
  const mod = await original<typeof import("../src/switcher/SwitcherItem")>();
  const React = await import("react");
  return {
    ...mod,
    SwitcherItem: profiled(React, mod.SwitcherItem, (p) =>
      counts.chrome.push(`item:${(p.node as { id: string }).id}`),
    ),
  };
});
vi.mock("../src/pane/PaneMenu", async (original) => {
  const mod = await original<typeof import("../src/pane/PaneMenu")>();
  const React = await import("react");
  return { ...mod, PaneMenu: profiled(React, mod.PaneMenu, () => counts.chrome.push("tabMenu")) };
});
vi.mock("../src/peek/Peek", async (original) => {
  const mod = await original<typeof import("../src/peek/Peek")>();
  const React = await import("react");
  return { ...mod, Peek: profiled(React, mod.Peek, () => counts.chrome.push("peek")) };
});
vi.mock("../src/shelf/Shelf", async (original) => {
  const mod = await original<typeof import("../src/shelf/Shelf")>();
  const React = await import("react");
  return { ...mod, Shelf: profiled(React, mod.Shelf, () => counts.chrome.push("shelf")) };
});
vi.mock("../src/dialogs/ConfirmDiscard", async (original) => {
  const mod = await original<typeof import("../src/dialogs/ConfirmDiscard")>();
  const React = await import("react");
  return {
    ...mod,
    ConfirmDiscard: profiled(React, mod.ConfirmDiscard, () => counts.chrome.push("confirm")),
  };
});
// The workspace (`Panes`) places every frame on each render it does: one call of `frames` is one render of it.
vi.mock("../../core/src/present/frames", async (original) => {
  const mod = await original<typeof import("../../core/src/present/frames")>();
  return {
    ...mod,
    frames: (...args: Parameters<typeof mod.frames>) => {
      counts.panes++;
      return mod.frames(...args);
    },
  };
});

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <p>Note {params.id}</p>,
});

const W = 2400,
  H = 1000;
const size = { clientWidth: W, clientHeight: H };
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  for (const [k, v] of Object.entries(size))
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
});
afterAll(() => {
  for (const k of Object.keys(size))
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
});

// Frames are counted, not waited for: the drag tests step a clock of their own, one `frame()` being one animation
// frame, so how busy the machine is changes how long a test takes and never what it counts. (jsdom's real
// requestAnimationFrame fires every 16 ms of wall time, so 60 frames timed out a loaded run, and the timeout then
// left a drag half done for every test after it.)
let pending = new Map<number, FrameRequestCallback>();
let nextFrame = 0;
beforeEach(() => {
  pending = new Map();
  nextFrame = 0;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    pending.set(++nextFrame, cb);
    return nextFrame;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => void pending.delete(id));
});
afterEach(async () => {
  // Whatever a failed test left in flight (a drag, a held key) ends here, so the next test starts clean.
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    window.dispatchEvent(new PointerEvent("pointerup", {}));
  });
  cleanup();
  vi.unstubAllGlobals();
});

/** Ten panes: five columns of two. */
const make = () =>
  createJali({
    panes: [note],
    layout: row(
      ...[0, 1, 2, 3, 4].map((c) => column(note({ id: c * 2 + 1 }), note({ id: c * 2 + 2 }))),
    ),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: W, height: H },
    settings: { paneCap: 10 },
    moveFocus: false,
  });

const reset = () => {
  counts.frame.length = 0;
  counts.body.length = 0;
  counts.panes = 0;
  counts.dividers = 0;
  counts.chrome.length = 0;
};
/** One animation frame: runs what was asked for since the last one (and what those ask for waits for the next). */
const frame = async () => {
  const due = [...pending];
  pending.clear();
  for (const [, cb] of due) cb(performance.now());
};

describe("render counts", () => {
  it("a keyboard resize commits no pane frames or bodies, updating their boxes directly on the DOM", () => {
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    expect(storeOf(jali).model().visible).toHaveLength(10);
    // The divider inside the first column: its neighbours are that column's two panes.
    const first = storeOf(jali)
      .model()
      .resolved.dividers.find((d) => d.neighbours?.[0]?.length === 1)!;
    const [[a], [b]] = first.neighbours!;
    const handle = container.querySelector<HTMLElement>(
      `[data-divider="${first.parentId}:${first.index}"] [role="separator"], [role="separator"][data-divider="${first.parentId}:${first.index}"]`,
    )!;
    expect(handle).not.toBeNull();
    const vertical = first.rect.width > first.rect.height;
    const key = vertical ? "ArrowDown" : "ArrowRight";
    const paneEl = (id: string) => container.querySelector<HTMLElement>(`[data-pane="${id}"]`)!;
    const before = storeOf(jali).model().resolved;
    const beforeSizeA = parseFloat(paneEl(a!).style[vertical ? "height" : "width"]);
    const steps: string[][] = [];
    const total = { frame: 0, panes: 0, dividers: 0 };
    for (let i = 0; i < 10; i++) {
      reset();
      act(() => void fireEvent.keyDown(handle, { key }));
      steps.push([...new Set(counts.frame)].sort());
      total.frame += counts.frame.length;
      total.panes += counts.panes;
      total.dividers += counts.dividers;
      expect(counts.body).toEqual([]);
    }
    // eslint-disable-next-line no-console
    console.info(
      `keyboard resize, 10 steps: Panes ${total.panes}, DividerLayer ${total.dividers}, PaneFrame ${total.frame}`,
    );
    expect(storeOf(jali).model().resolved).not.toBe(before);
    for (const ids of steps) expect(ids).toEqual([]);
    const afterSizeA = parseFloat(paneEl(a!).style[vertical ? "height" : "width"]);
    expect(afterSizeA).toBeGreaterThan(beforeSizeA);
    const boxB = storeOf(jali)
      .model()
      .resolved.panes.find((p) => p.id === b)!.rect;
    expect(parseFloat(paneEl(b!).style[vertical ? "height" : "width"])).toBe(
      vertical ? boxB.height : boxB.width,
    );
  });

  it("moves a folded tab to its new group even when the same panes stay folded", () => {
    const kind = (name: string, width: number, height: number) =>
      definePane(name, {
        title: name,
        width: { min: width },
        height: { min: height },
        Component: () => null,
      });
    const small = kind("small", 100, 80);
    const list = kind("list", 320, 120);
    const wide = kind("wide", 640, 240);
    const inspector = kind("inspector", 280, 100);
    const jali = createJali({
      panes: [small, list, wide, inspector],
      layout: column(small(), row(list(), column(list(), wide(), inspector())), wide()),
      storage: memoryStorage(),
      moveFocus: false,
    });
    const { container } = render(<JaliRoot jali={jali} />);
    const store = storeOf(jali);
    const resize = (height: number) =>
      act(() => {
        store.measure({ area: { width: 800, height }, dir: "ltr", hinge: undefined });
      });
    resize(700);
    // A second step enters the direct-paint path after folding.
    resize(701);
    const before = store.model();
    const tabs = () =>
      Array.from(container.querySelectorAll('[role="tablist"]'), (el) => el.textContent);
    expect(tabs()).toEqual(["list", "wide"]);
    resize(1000);
    expect(store.model().folded).toEqual(before.folded);
    expect(store.model().resolved.stacks).not.toEqual(before.resolved.stacks);
    expect(tabs()).toEqual(["small", "wide"]);
  });

  it("a geometry-only window resize commits no workspace, dividers, frames, bodies or chrome and does not re-run allow.when", () => {
    const allowWhen = vi.fn(() => true);
    const jali = createJali({
      panes: [note],
      layout: row(
        ...[0, 1, 2, 3, 4].map((c) => column(note({ id: c * 2 + 1 }), note({ id: c * 2 + 2 }))),
      ),
      allow: { when: allowWhen },
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: W, height: H },
      settings: { paneCap: 10 },
      moveFocus: false,
    });
    const { container } = render(<JaliRoot jali={jali} />);
    const store = storeOf(jali);
    expect(store.model().visible).toHaveLength(10);
    const firstId = store.model().visible[0]!;
    const secondId = store.model().visible[1]!;
    const inner = container.querySelector<HTMLElement>(".jali-layout-inner")!;
    const el = container.querySelector<HTMLElement>(`[data-pane="${firstId}"]`)!;
    const divider = container.querySelector<HTMLElement>('.jali-divider-row[role="separator"]')!;
    const initialAriaText = divider.getAttribute("aria-valuetext");
    reset();
    allowWhen.mockClear();
    for (const width of [1800, 2400, 1800]) {
      act(() => {
        store.measure({ area: { width, height: H }, dir: "ltr", hinge: undefined });
      });
    }
    expect(counts.panes).toBe(0);
    expect(counts.dividers).toBe(0);
    expect(counts.frame).toEqual([]);
    expect(counts.body).toEqual([]);
    expect(counts.chrome).toEqual([]);
    expect(allowWhen).not.toHaveBeenCalled();
    // Verify DOM boxes, inner container, and divider geometry/ARIA reflect the 1800px width.
    const expected1800 = store.model().resolved.panes.find((p) => p.id === firstId)!.rect;
    const expectedDiv1800 = store.model().resolved.dividers.find((d) => d.axis === "row")!.rect;
    expect(parseFloat(inner.style.width)).toBe(1800);
    expect(parseFloat(el.style.width)).toBe(expected1800.width);
    expect(parseFloat(divider.style.left)).toBe(expectedDiv1800.x);
    expect(divider.getAttribute("aria-valuetext")).not.toBe(initialAriaText);
    // A subsequent non-geometry update (focus) renders with the fresh 1800px geometry, never stale 2400px.
    act(() => void store.actions.focus(secondId));
    expect(parseFloat(inner.style.width)).toBe(1800);
    expect(parseFloat(el.style.width)).toBe(expected1800.width);
    expect(parseFloat(divider.style.left)).toBe(expectedDiv1800.x);

    // Narrowing enough to fold panes leaves the direct-DOM fast path and renders the folded tabs.
    reset();
    act(() => {
      store.measure({ area: { width: 700, height: H }, dir: "ltr", hinge: undefined });
    });
    expect(store.model().folded.length).toBeGreaterThan(0);
    expect(counts.panes).toBeGreaterThan(0);
    expect(container.querySelectorAll('[role="tab"]').length).toBeGreaterThan(0);
  });

  it("a pane drag commits no pane frame or body per pointermove: only where it would land changes them", async () => {
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    const m = storeOf(jali).model();
    const dragged = m.visible[0]!;
    const header = container.querySelector<HTMLElement>(
      `[data-pane="${dragged}"] .jali-pane-header`,
    )!;
    await act(async () => {
      fireEvent.pointerDown(header, { button: 0, clientX: 20, clientY: 20 });
    });
    reset();
    const targets: (string | undefined)[] = [];
    let moves = 0;
    let workspaceCommits = 0;
    for (let i = 0; i < 60; i++) {
      // Across the top row, left to right.
      const x = 40 + (i * (W - 80)) / 59,
        y = 250 + (i % 3);
      await act(async () => {
        window.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y }));
        await frame();
      });
      moves++;
      const d = storeOf(jali).get().dnd;
      targets.push(d?.target && `${d.target}:${d.zone}`);
    }
    workspaceCommits = counts.panes;
    const changes = targets.filter((t, i) => t !== targets[i - 1]).length;
    // eslint-disable-next-line no-console
    console.info(
      `pane drag, ${moves} moves, ${changes} changes of target: Panes ${workspaceCommits}, DividerLayer ${counts.dividers}, PaneFrame ${counts.frame.length}, PaneBody ${counts.body.length}`,
    );
    // The drag did cross panes: the pointer's moves were heard.
    expect(changes).toBeGreaterThan(1);
    expect(counts.body).toEqual([]);
    expect(counts.dividers).toBe(0);
    // The workspace and frames hear only the drag starting and a change of target pane.
    expect(workspaceCommits).toBeLessThanOrEqual(changes + 1);
    expect(counts.frame.length).toBeLessThanOrEqual(2 * changes + 1);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(storeOf(jali).get().dnd).toBeNull();
  });

  it("a drag writes dnd at most once a frame, and a release lands where the pointer last was", async () => {
    const jali = make();
    const { container } = render(<JaliRoot jali={jali} />);
    const store = storeOf(jali);
    const header = container.querySelector<HTMLElement>(
      `[data-pane="${storeOf(jali).model().visible[0]}"] .jali-pane-header`,
    )!;
    let writes = 0;
    let last = store.get().dnd;
    const off = store.subscribe(() => {
      if (store.get().dnd !== last) writes++;
      last = store.get().dnd;
    });
    await act(async () => {
      fireEvent.pointerDown(header, { button: 0, clientX: 20, clientY: 20 });
    });
    // Ten moves inside one frame: one write.
    await act(async () => {
      for (let i = 0; i < 10; i++)
        window.dispatchEvent(
          new PointerEvent("pointermove", { clientX: 100 + i * 10, clientY: 250 }),
        );
      await frame();
    });
    expect(writes).toBe(1);
    // The same point again writes nothing.
    await act(async () => {
      window.dispatchEvent(new PointerEvent("pointermove", { clientX: 190, clientY: 250 }));
      await frame();
    });
    expect(writes).toBe(1);
    // Moved onto another column's pane and released before the frame: the drop is there.
    const layouts: unknown[] = [];
    const offLayout = jali.on("layout", (e) => void layouts.push(e));
    const target = storeOf(jali)
      .model()
      .resolved.panes.find((b) => b.id === storeOf(jali).model().visible[6])!;
    await act(async () => {
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          clientX: target.rect.x + target.rect.width / 2,
          clientY: target.rect.y + target.rect.height / 2,
        }),
      );
      window.dispatchEvent(new PointerEvent("pointerup", {}));
    });
    expect(layouts).toHaveLength(1);
    expect(store.get().dnd).toBeNull();
    off();
    offLayout();
  });

  it("a pane's live title doesn't resolve the layout again", () => {
    const jali = make();
    render(<JaliRoot jali={jali} />);
    const store = storeOf(jali);
    const before = store.model();
    const id = before.visible[0]!;
    act(() => void store.actions.setTitle(id, "Live 1"));
    const after = store.model();
    expect(after.title(id)).toBe("Live 1");
    expect(after.resolved).toBe(before.resolved);
    expect(after.content).toBe(before.content);
    expect(after.flat).toBe(before.flat);
    expect(after.groups).toBe(before.groups);
    // And a model asked for again is the same object.
    expect(store.model()).toBe(after);
  });

  it("a live title commits only the frame that shows it: its own pane's, or the frame of its tab's strip", () => {
    const jali = createJali({
      panes: [note],
      layout: row(
        tabs(note({ id: 1 }), note({ id: 2 }), note({ id: 3 })),
        note({ id: 4 }),
        column(note({ id: 5 }), note({ id: 6 })),
      ),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: W, height: H },
      moveFocus: false,
    });
    const { container } = render(<JaliRoot jali={jali} />);
    const store = storeOf(jali);
    const m = storeOf(jali).model();
    const group = m.visible.find((id) => m.stackOf(id))!;
    const behind = m.stackOf(group)!.children.find((c) => c.id !== group)!.id;
    const [single, other] = m.visible.filter((id) => !m.stackOf(id));
    expect(single && other && behind).toBeTruthy();

    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(single!, `Live ${i}`));
    expect(container.querySelector(`[data-pane="${single}"] .jali-pane-title`)?.textContent).toBe(
      "Live 4",
    );
    expect(counts.frame).toEqual(Array(5).fill(single));
    expect(counts.body).toEqual([]);
    // Nor the workspace: it draws no title (it rendered once a title before 21 Nov).
    expect(counts.panes).toBe(0);

    // A tab behind in a group: the group's frame, whose strip lists it, and the tab's own frame, hidden behind, whose
    // region is named by it. No other frame, and each once.
    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(behind, `Tab ${i}`));
    expect(container.querySelector(`[data-tab="${behind}"]`)?.getAttribute("aria-label")).toBe(
      "Tab 4",
    );
    // The same pair five times, read only.
    // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type
    expect(counts.frame).toEqual(Array(5).fill([group, behind]).flat());
    expect(counts.body).toEqual([]);

    // The same title again, or one cleared that was never set: nothing re-renders.
    reset();
    act(() => void store.actions.setTitle(single!, "Live 4"));
    act(() => void store.actions.setTitle(other!, null));
    expect(counts.frame).toEqual([]);
  });

  it("listCommands keeps its array while nothing a command shows changes", async () => {
    const seen: unknown[] = [];
    function Probe() {
      const jali = useJali();
      seen.push(
        useSyncExternalStore(
          jali.subscribe,
          () => listCommands(jali),
          () => listCommands(jali),
        ),
      );
      return null;
    }
    const jali = make();
    const { container } = render(
      <JaliRoot jali={jali}>
        <JaliView />
        <Probe />
      </JaliRoot>,
    );
    const store = storeOf(jali);
    const first = seen.at(-1);
    // A drag across the panes: dnd changes on every move.
    const header = container.querySelector<HTMLElement>(
      `[data-pane="${storeOf(jali).model().visible[0]}"] .jali-pane-header`,
    )!;
    await act(async () => {
      fireEvent.pointerDown(header, { button: 0, clientX: 20, clientY: 20 });
    });
    for (let i = 0; i < 20; i++)
      await act(async () => {
        window.dispatchEvent(
          new PointerEvent("pointermove", { clientX: 40 + i * 50, clientY: 250 }),
        );
        await frame();
      });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(new Set(seen.slice(seen.indexOf(first))).size).toBe(1);
    // A divider moved and focus moved, in this even layout: nothing listed changes.
    act(() => void store.actions.focus(storeOf(jali).model().visible[3]!));
    const d = storeOf(jali).model().resolved.dividers[0]!;
    act(() => void store.actions.setDividerSize(d.parentId, d.index, 300));
    expect(seen.at(-1)).toBe(first);
    // The focused pane lists a command of its own: a new list.
    act(
      () =>
        void store.actions.setPaneCommands(storeOf(jali).model().visible[3]!, [
          { id: "refresh", title: "Refresh", run: () => {} },
        ]),
    );
    expect(seen.at(-1)).not.toBe(first);
    expect((seen.at(-1) as { title: string }[])[0]!.title).toBe("Refresh");
  });

  it("a tab strip's underline observes its tabs once, not again on every render", () => {
    const made: Element[] = [];
    const Before = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe(el: Element) {
        made.push(el);
      }
      unobserve() {}
      disconnect() {}
    };
    try {
      const jali = createJali({
        panes: [note],
        layout: row(tabs(note({ id: 1 }), note({ id: 2 }), note({ id: 3 })), note({ id: 4 })),
        features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
        storage: memoryStorage(),
        size: { width: W, height: H },
        moveFocus: false,
      });
      const { container } = render(<JaliRoot jali={jali} />);
      expect(container.querySelector(".jali-tab-indicator")).not.toBeNull();
      const store = storeOf(jali);
      const other = storeOf(jali)
        .model()
        .visible.find((id) => !store.model().stackOf(id))!;
      made.length = 0;
      // A new title for the pane beside the strip changes nothing it measures.
      for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(other, `Live ${i}`));
      expect(made).toEqual([]);
    } finally {
      globalThis.ResizeObserver = Before;
    }
  });

  it("a tab strip's underline watches all its tabs with one observer, and a change inside a tab doesn't measure it", async () => {
    // Each observer made, with what it watches (#31). The underline's watch the strip's part and its tabs' pieces.
    const observers: Element[][] = [];
    const Before = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      watched: Element[] = [];
      constructor() {
        observers.push(this.watched);
      }
      observe(el: Element) {
        this.watched.push(el);
      }
      unobserve() {}
      disconnect() {}
    };
    try {
      const jali = createJali({
        panes: [note],
        layout: row(tabs(...Array.from({ length: 10 }, (_, i) => note({ id: i + 1 })))),
        storage: memoryStorage(),
        size: { width: W, height: H },
        moveFocus: false,
      });
      const { container } = render(<JaliRoot jali={jali} />);
      const part = container.querySelector(".jali-tab-indicator")!.parentElement!;
      const tabParts = new Set([part, ...part.querySelectorAll(".jali-tab-item > *")]);
      expect(tabParts.size).toBe(21);
      // The strip watches its part too (to show its scroll buttons), with its own observer.
      const underline = observers.filter((w) => w.some((el) => el !== part && tabParts.has(el)));
      expect(underline).toHaveLength(1);
      expect(new Set(underline[0])).toEqual(tabParts);
      // The underline measures by the shown tab's place in its item: a mark added inside a tab (its size is what the
      // observer watches) is not a tab added, closed or moved.
      let measured = 0;
      const shown = part.querySelector('[role="tab"][aria-selected="true"]')!;
      Object.defineProperty(shown, "offsetTop", { get: () => (measured++, 0) });
      part.querySelector(".jali-tab-title")!.append(document.createElement("span"));
      await act(async () => {});
      expect(measured).toBe(0);
      // A tab moved is: it shifts the shown one.
      part.append(part.querySelector(".jali-tab-item")!);
      await act(async () => {});
      expect(measured).toBe(1);
    } finally {
      globalThis.ResizeObserver = Before;
    }
  });

  it("a frame that renders again for focus doesn't measure its header or tab strip again", async () => {
    // #32: a new rename check each render put the strip's measure in every render, and the header checked its width
    // after every render; what they measure is the same when only the focus moved.
    const jali = createJali({
      panes: [note],
      layout: row(tabs(note({ id: 1 }), note({ id: 2 })), note({ id: 3 })),
      features: defaultFeatures(),
      storage: memoryStorage(),
      size: { width: W, height: H },
      moveFocus: false,
    });
    const { container } = render(<JaliRoot jali={jali} />);
    const store = storeOf(jali);
    const tab = store.model().visible.find((id) => store.model().stackOf(id))!;
    const other = store.model().visible.find((id) => !store.model().stackOf(id))!;
    await act(async () => void jali.actions.focus(other));
    const strip = container.querySelector<HTMLElement>(".jali-tabs")!;
    const header = strip.closest<HTMLElement>(".jali-pane-header")!;
    let strips = 0,
      headers = 0;
    const read = strip.style.getPropertyValue.bind(strip.style);
    strip.style.getPropertyValue = (p) => (strips++, read(p));
    Object.defineProperty(header, "clientWidth", { get: () => (headers++, W) });
    reset();
    await act(async () => void jali.actions.focus(tab));
    await act(async () => void jali.actions.focus(other));
    expect(counts.frame.length).toBeGreaterThan(0);
    expect({ strips, headers }).toEqual({ strips: 0, headers: 0 });
  });

  it("an inline icons object doesn't re-render the frames", () => {
    const Close = () => <svg data-mine="" />;
    const jali = make();
    let bump = () => {};
    function Host() {
      const [n, setN] = useState(0);
      bump = () => setN(n + 1);
      return <JaliRoot jali={jali} icons={{ close: Close }} data-n={n} />;
    }
    const { container } = render(<Host />);
    expect(container.querySelector("[data-mine]")).not.toBeNull();
    reset();
    act(() => bump());
    act(() => bump());
    expect(counts.frame).toEqual([]);
  });

  /** A tab group of three, a pane, and a column of two: a frame per pane, one with a tab strip. */
  const grouped = (more: Partial<Parameters<typeof createJali>[0]> = {}) => {
    const jali = createJali({
      panes: [note],
      layout: row(
        tabs(note({ id: 1 }), note({ id: 2 }), note({ id: 3 })),
        note({ id: 4 }),
        column(note({ id: 5 }), note({ id: 6 })),
      ),
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: W, height: H },
      moveFocus: false,
      ...more,
    });
    const m = storeOf(jali).model();
    const group = m.visible.find((id) => m.stackOf(id))!;
    const behind = m.stackOf(group)!.children.find((c) => c.id !== group)!.id;
    const [single, other] = m.visible.filter((id) => !m.stackOf(id)) as [string, string];
    return { jali, store: storeOf(jali), group, behind, single, other };
  };
  /** Five changes to one pane's data-* attributes, then five to its unsaved mark (on, off, on, off, on). */
  const markFive = (store: ReturnType<typeof storeOf>, id: string) => {
    for (let i = 0; i < 5; i++)
      act(() => void store.actions.setPaneAttributes(id, { "data-status": `s${i}` }));
    for (let i = 0; i < 5; i++)
      act(() => void store.actions.setUnsaved(id, i % 2 ? null : "a draft"));
  };
  const chrome = (part: string) => counts.chrome.filter((c) => c === part).length;

  it("a pane's data-* attributes and unsaved mark commit only the frame that shows it", () => {
    const { jali, store, group, behind, single } = grouped();
    const { container } = render(<JaliRoot jali={jali} />);

    reset();
    markFive(store, single);
    expect(container.querySelector(`[data-pane="${single}"]`)?.getAttribute("data-status")).toBe(
      "s4",
    );
    // eslint-disable-next-line no-console
    console.info(`a pane's 10 marks: PaneFrame ${counts.frame.length}`);
    expect(counts.frame).toEqual(Array(10).fill(single));
    expect(counts.body).toEqual([]);
    // Nothing outside the frames hears it: the closed discard question, the peek with nothing in it.
    expect(counts.chrome).toEqual([]);

    // A tab behind in a group: the group's frame, whose strip shows the tab and its marks, and the tab's own frame,
    // hidden behind, which carries them.
    reset();
    markFive(store, behind);
    const tab = container.querySelector(`[data-tab="${behind}"]`);
    expect(tab?.getAttribute("data-status")).toBe("s4");
    expect(tab?.hasAttribute("data-unsaved")).toBe(true);
    // eslint-disable-next-line no-console
    console.info(`a tab behind's 10 marks: PaneFrame ${counts.frame.length}`);
    expect([...counts.frame].sort()).toEqual(
      [...Array(10).fill(group), ...Array(10).fill(behind)].sort(),
    );
    expect(counts.chrome).toEqual([]);
  });

  it("an open tab menu re-renders for its own tab only", () => {
    const { jali, store, behind, single } = grouped();
    const { container } = render(<JaliRoot jali={jali} />);
    act(() => void fireEvent.contextMenu(container.querySelector(`[data-tab="${behind}"]`)!));
    const menu = () => document.querySelector(".jali-tab-actions-menu");
    expect(menu()).not.toBeNull();

    // Another pane's title and marks: the menu doesn't hear them.
    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(single, `Live ${i}`));
    markFive(store, single);
    // eslint-disable-next-line no-console
    console.info(`open tab menu, 15 changes to another pane: PaneMenu ${chrome("tabMenu")}`);
    expect(chrome("tabMenu")).toBe(0);

    // Its own tab's title names it.
    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(behind, `Tab ${i}`));
    expect(menu()?.getAttribute("aria-label")).toContain("Tab 4");
    expect(chrome("tabMenu")).toBe(5);
  });

  it("single view's switcher re-renders only the entry of the pane that changed", () => {
    const { jali, store, single } = grouped({ phone: { below: W + 1 } });
    const { container } = render(<JaliRoot jali={jali} />);
    expect(store.model().onePane).toBe(true);
    const entries = [...container.querySelectorAll(".jali-switch-item")];
    expect(entries).toHaveLength(6);

    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(single, `Live ${i}`));
    markFive(store, single);
    const entry = entries.find((e) => e.textContent?.includes("Live 4"));
    expect(entry?.getAttribute("data-status")).toBe("s4");
    const items = counts.chrome.filter((c) => c.startsWith("item:"));
    // eslint-disable-next-line no-console
    console.info(
      `switcher, 15 changes to one pane: SwitcherItem ${items.length}, Panes ${counts.panes}`,
    );
    expect(items).toEqual(Array(15).fill(`item:${single}`));
    expect(counts.chrome.filter((c) => !c.startsWith("item:"))).toEqual([]);
    // The workspace itself draws no title: it doesn't render again for one.
    expect(counts.panes).toBe(0);
  });

  it("the peek re-renders for the pane showing its object, and for no other", () => {
    const { jali, store, single, other } = grouped();
    const { container } = render(<JaliRoot jali={jali} />);
    // The peek shows the object `single` shows.
    act(() => void store.actions.peek(other, store.model().pane(single)!.ref));
    const peek = () => container.querySelector("[data-testid=peek]");
    expect(peek()?.querySelector("h2")?.textContent).toBe("Note 4");

    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(other, `Live ${i}`));
    markFive(store, other);
    // eslint-disable-next-line no-console
    console.info(`peek, 15 changes to a pane showing another object: Peek ${chrome("peek")}`);
    expect(chrome("peek")).toBe(0);

    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(single, `Live ${i}`));
    markFive(store, single);
    expect(peek()?.querySelector("h2")?.textContent).toBe("Live 4");
    expect(peek()?.getAttribute("data-status")).toBe("s4");
    expect(chrome("peek")).toBe(15);
  });

  it("the shelf re-renders for its own chips' panes, and for no other", () => {
    const { jali, store, single, other } = grouped();
    const { container } = render(
      <JaliRoot jali={jali}>
        <JaliView />
        <Shelf />
      </JaliRoot>,
    );
    act(() => void store.actions.tuck(other));
    const chip = () => container.querySelector(`[data-chip="${other}"]`);
    expect(chip()).not.toBeNull();

    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(single, `Live ${i}`));
    markFive(store, single);
    // eslint-disable-next-line no-console
    console.info(`shelf, 15 changes to a pane not on it: Shelf ${chrome("shelf")}`);
    expect(chrome("shelf")).toBe(0);

    reset();
    for (let i = 0; i < 5; i++) act(() => void store.actions.setTitle(other, `Tucked ${i}`));
    markFive(store, other);
    expect(chip()?.textContent).toContain("Tucked 4");
    expect(chrome("shelf")).toBe(15);
  });

  it("the shelf measures its chips when they change, not on every render", () => {
    // #32: it measured after every render; one of its host's re-renders changes none of its chips.
    const { jali, store, other } = grouped();
    let bump = () => {};
    function Host() {
      const [n, setN] = useState(0);
      bump = () => setN(n + 1);
      return (
        <JaliRoot jali={jali} data-n={n}>
          <JaliView />
          <Shelf />
        </JaliRoot>
      );
    }
    const { container } = render(<Host />);
    act(() => void store.actions.tuck(other));
    const scroll = container.querySelector<HTMLElement>(".jali-shelf-scroll")!;
    let measured = 0;
    const box = scroll.getBoundingClientRect.bind(scroll);
    scroll.getBoundingClientRect = () => (measured++, box());
    reset();
    for (let i = 0; i < 3; i++) act(() => bump());
    expect(chrome("shelf")).toBe(3);
    expect(measured).toBe(0);
    // A chip's new title is measured.
    act(() => void store.actions.setTitle(other, "A much longer title"));
    expect(measured).toBe(1);
  });
});

describe("the drag chip (#30)", () => {
  it("follows the pointer in one commit per frame: its place is written, never set as state", async () => {
    const jali = make();
    let commits = 0;
    const { container } = render(
      <Profiler
        id="all"
        onRender={() => {
          commits++;
        }}
      >
        <JaliRoot jali={jali} />
      </Profiler>,
    );
    const header = container.querySelector<HTMLElement>(
      `[data-pane="${storeOf(jali).model().visible[0]}"] .jali-pane-header`,
    )!;
    await act(async () => {
      fireEvent.pointerDown(header, { button: 0, clientX: 20, clientY: 20 });
    });
    const move = (x: number) =>
      act(async () => {
        window.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: 250 }));
        await frame();
      });
    await move(100);
    const chip = () => container.querySelector<HTMLElement>(".jali-drag-chip")!;
    expect(chip()).not.toBeNull();
    for (let i = 1; i <= 5; i++) {
      commits = 0;
      await move(100 + i * 7);
      expect(commits).toBe(1);
      expect(chip().style.left).toBe(`${storeOf(jali).get().dnd!.x + 12}px`);
    }
  });
});
