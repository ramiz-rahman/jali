/**
 * Property tests (fast-check): laws that hold for every input, not for chosen examples. Each property draws its own
 * inputs and shrinks a failure to a small case; a failure prints its seed, and `PROPS_RUNS=5000` runs more.
 *
 * - Actions: random sequences of the public actions, resizes and divider drags, from a few start layouts, in either
 *   direction. After every step the layout is valid, focus and zoom are on panes that exist, every rect is finite and
 *   not negative, no two panes on screen overlap, every divider is inside its range, panes keep inside the room, and
 *   the focused pane is on screen (fuzz.test.ts checks the address and stability over the same actions).
 * - Close then undo puts back the arrangement, the overlay and every pane as they were.
 * - Right to left mirrors left to right; resolving is pure.
 * - The link codec and the pane address codec round-trip; `shares` fills its budget, keeps minimums and is monotone.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import * as fc from "fast-check";
import {
  column,
  createJali,
  memoryLocation,
  memoryStorage,
  pane,
  row,
  tabs,
  type Edge,
  type Jali,
  type LayoutInput,
  type ObjectRef,
  type PaneKindBase,
} from "@jali/core";
import { storeOf, layout as L } from "@jali/core/adapter";
import { urlSync } from "../src/url/feature";
import { decodeRef, encodeRef } from "../src/url/search";
import { shares, type Share } from "../src/layout/geometry/shares";

const RUNS = Number(process.env.PROPS_RUNS ?? 0) || undefined;
const runs = (n: number) => ({ numRuns: RUNS ?? n });

const kinds: PaneKindBase[] = [
  { kind: "list", title: "List", width: { min: 260, comfortable: 360 }, selects: "item" },
  { kind: "item", title: "Item", params: { id: Number }, width: { min: 320, max: 700 } },
  { kind: "wide", title: "Wide", width: { min: 520 }, height: { min: 300 } },
  { kind: "tall", title: "Tall", width: { min: 100 }, height: { min: 250, max: 400 } },
  { kind: "note", title: "Note", params: { n: Number }, scratch: true, width: { min: 0 } },
];
const launcher = { kind: "launcher", title: "New", width: { min: 240 } };
const item = (id: number): ObjectRef => ({ kind: "item", params: { id } });
const list: ObjectRef = { kind: "list", params: {} };
const wide: ObjectRef = { kind: "wide", params: {} };
const tall: ObjectRef = { kind: "tall", params: {} };
const note: ObjectRef = { kind: "note", params: { n: 1 } };
const refs: ObjectRef[] = [item(1), item(2), item(3), wide, tall, note, list];
const START: LayoutInput[] = [
  row(list, item(1)),
  row(pane(list, { id: "l" }), tabs(pane(item(1), { linkedTo: "l" }), item(2), wide), note),
  column(pane(list), row(item(1), tall)),
  row({ scroll: "x" }, item(1), item(2), item(3), wide),
];

const dim = fc.oneof(
  fc.constantFrom(0, 1, 0.5, 599.5, 600, 1e5),
  fc.double({ min: 0, max: 3000, noNaN: true }),
  fc.integer({ min: 300, max: 2500 }),
);
const edge = fc.constantFrom<Edge>("left", "right", "top", "bottom");
type Act = readonly [string, ...unknown[]];
const act: fc.Arbitrary<Act> = fc.oneof(
  // openBeside from the focused pane (true) or from any pane.
  fc.tuple(fc.constant("openBeside"), fc.nat(), fc.nat(refs.length - 1), edge, fc.boolean()),
  fc.tuple(fc.constantFrom("openHere", "addTab"), fc.nat(), fc.nat(refs.length - 1)),
  fc.tuple(
    fc.constantFrom(
      "close",
      "closeOthers",
      "tuck",
      "putBack",
      "swapWithNext",
      "moveOutOfRow",
      "unmerge",
      "toggleZoom",
      "focus",
      "split",
      "newTab",
      "remove",
    ),
    fc.nat(),
  ),
  fc.tuple(fc.constantFrom("undo", "autoLayout")),
  fc.tuple(fc.constant("move"), fc.nat(), edge),
  fc.tuple(fc.constant("mergeInto"), fc.nat(), fc.nat()),
  fc.tuple(fc.constant("moveTab"), fc.nat(), fc.integer({ min: -1, max: 5 })),
  fc.tuple(fc.constant("closeTabs"), fc.nat(), fc.constantFrom("others", "after")),
  fc.tuple(fc.constant("area"), dim, dim),
  fc.tuple(fc.constant("divider"), fc.nat(), fc.integer({ min: -2000, max: 2000 })),
  fc.tuple(fc.constant("resetDivider"), fc.nat()),
  fc.tuple(fc.constant("paneCap"), fc.integer({ min: 1, max: 10 })),
);

/** What an action runs on: the instance, a pane by drawn number, and every action by name (the property draws names). */
interface On {
  jali: Jali;
  p: (i: unknown) => string;
  A: Record<string, (...args: unknown[]) => unknown>;
}
type Run = (on: On, ...args: unknown[]) => boolean;
/** An action on one drawn pane, which never hides the focused one. */
const onPane: Run = ({ p, A }, name, x) => (A[name as string]!(p(x)), false);
const storeFor = (on: On) => storeOf(on.jali);
/** The actions by name, each true when it may leave focus off screen by design (a link opened from a pane not focused). */
const byName: Record<string, Run> = {
  openBeside: (on, _, x, y, z, w) => {
    const focused = on.jali.get().view.focused;
    const source = w && focused ? focused : on.p(x);
    on.A.openBeside!(source, refs[y as number], { edge: z });
    return source !== focused || storeFor(on).get().settings.paneCap < 2;
  },
  openHere: (on, name, x, y) => (on.A[name as string]!(on.p(x), refs[y as number]), false),
  undo: (on, name) => (on.A[name as string]!(), false),
  move: (on, name, x, y) => (on.A[name as string]!(on.p(x), y), false),
  mergeInto: (on, _, x, y) => (on.A.mergeInto!(on.p(x), on.p(y)), false),
  area: (on, _, x, y) => (
    storeFor(on).set({ area: { width: x as number, height: y as number } }),
    false
  ),
  divider: (on, name, x, y) => {
    const ds = storeFor(on).model().resolved.dividers;
    if (!ds.length) return false;
    const d = ds[(x as number) % ds.length]!;
    if (name === "divider") storeFor(on).actions.resizeDivider(d.parentId, d.index, y as number);
    else storeFor(on).actions.resetDivider(d.parentId, d.index);
    return false;
  },
  paneCap: (on, _, x) => (on.jali.actions.changeSettings({ paneCap: x as number }), false),
};
byName.addTab = byName.openHere!;
byName.autoLayout = byName.undo!;
byName.closeTabs = byName.move!;
byName.moveTab = byName.move!;
byName.resetDivider = byName.divider!;

/** Runs one action; true when it may leave focus off screen by design (a link opened from a pane not focused). */
function run(jali: Jali, a: Act): boolean {
  const ids = L.tree.panes(jali.getLayout().root).map((p) => p.id);
  const on: On = {
    jali,
    p: (i) => ids[(i as number) % ids.length]!,
    A: jali.actions as unknown as On["A"],
  };
  return (byName[a[0]] ?? onPane)(on, ...a);
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
const overlap = (a: Rect, b: Rect) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5;

type Model = ReturnType<ReturnType<typeof storeOf>["model"]>;
type Shown = Model["resolved"]["panes"][number];

/** The layout is valid, and focus and zoom are on panes that exist. */
function soundTree(jali: Jali, step: string) {
  const layout = jali.getLayout();
  const v = L.validate(layout, storeOf(jali).env.kinds.registry(), { limits: false });
  expect(v.ok, `${step}: ${v.ok ? "" : v.errors[0]}`).toBe(true);
  const ids = new Set(L.tree.panes(layout.root).map((n) => n.id));
  const { focused, zoomed } = jali.get().view;
  if (focused) expect(ids.has(focused), `focus on a pane ${step}`).toBe(true);
  if (zoomed) expect(ids.has(zoomed), `zoom on a pane ${step}`).toBe(true);
}

/** Focus is on a pane on screen (one pane at a time shows the focused one; a room with no size shows none). */
function focusOnScreen(jali: Jali, mayHide: boolean, step: string) {
  const { focused } = jali.get().view;
  const m = storeOf(jali).model();
  const { width, height } = storeOf(jali).get().area;
  if (focused && !mayHide && !m.onePane && width >= 1 && height >= 1)
    expect(m.visible, `focused ${focused} on screen ${step}`).toContain(focused);
}

/** Every rect finite and not negative, and no two panes on screen over each other. */
function soundRects(shown: readonly Shown[], step: string) {
  for (const { rect: r } of shown) {
    expect([r.x, r.y, r.width, r.height].every(Number.isFinite), `finite ${step}`).toBe(true);
    expect(r.width >= 0 && r.height >= 0, `not negative ${step}`).toBe(true);
  }
  const unclipped = shown.filter((b) => !b.clip);
  unclipped.forEach((s, i) => {
    for (const t of unclipped.slice(i + 1))
      expect(overlap(s.rect, t.rect), `${s.id} over ${t.id} ${step}`).toBe(false);
  });
}

/** Inside the room across; down too where the room is tall enough for every pane's least height. */
const inside = (r: Rect, area: { width: number; height: number }) =>
  r.x >= -0.5 &&
  r.x + r.width <= area.width + 0.5 &&
  r.y >= -0.5 &&
  (area.height < 700 || r.y + r.height <= area.height + 0.5);

/** After a step: a sound tree, focus on screen, sound rects, dividers in range, panes inside the room. */
function soundStep(jali: Jali, mayHide: boolean, step: string) {
  soundTree(jali, step);
  focusOnScreen(jali, mayHide, step);
  const m = storeOf(jali).model();
  const area = storeOf(jali).get().area;
  const shown = m.resolved.panes.filter((b) => !b.hidden);
  soundRects(shown, step);
  for (const d of m.resolved.dividers)
    expect(d.min <= d.value + 1e-6 && d.value <= d.max + 1e-6, `divider in range ${step}`).toBe(
      true,
    );
  if (m.onePane || area.width <= 0) return;
  for (const { rect, clip } of shown)
    if (!clip) expect(inside(rect, area), `inside ${JSON.stringify(area)} ${step}`).toBe(true);
}

const make = (start: number, dir: "ltr" | "rtl" = "ltr") => {
  const jali = createJali({
    panes: kinds,
    launcher,
    layout: START[start]!,
    features: [urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1400, height: 800 },
    moveFocus: false,
    dir,
  });
  jali.start();
  return jali;
};

describe("properties", () => {
  beforeAll(() => void vi.useFakeTimers());
  afterAll(() => void vi.useRealTimers());

  it("every action leaves a sound layout, with focus on screen", async () => {
    await fc.assert(
      fc.property(
        fc.nat(START.length - 1),
        fc.constantFrom<"ltr" | "rtl">("ltr", "rtl"),
        fc.array(act, { maxLength: 25 }),
        (start, dir, actions) => {
          const jali = make(start, dir);
          try {
            for (const a of actions) {
              const mayHide = run(jali, a);
              vi.advanceTimersByTime(500);
              soundStep(jali, mayHide, `after ${JSON.stringify(a)}`);
            }
          } finally {
            jali.destroy();
          }
        },
      ),
      // Undo a tuck after a merge changes the active tab of the restored pane. A pane opened while the room had no
      // height, then the room grown just past a fold: the refit keeps the focused pane in front.
      {
        ...runs(150),
        examples: [
          [
            0,
            "ltr",
            [
              ["area", 646, 0],
              ["openBeside", 0, 0, "bottom", false],
              ["area", 600, 300],
            ],
          ],
          [
            2,
            "ltr",
            [
              ["openHere", 2, 1],
              ["openBeside", 0, 0, "left", true],
              ["area", 646, 1],
              ["tuck", 2],
            ],
          ],
          [
            3,
            "ltr",
            [
              ["moveOutOfRow", 0],
              ["area", 600, 300],
              ["openBeside", 1, 0, "left", false],
              ["move", 1, "right"],
            ],
          ],
          [1, "ltr", [["openBeside", 2, 0, "left", false], ["autoLayout"], ["tuck", 5]]],
          // Closing a background tab can refold the focused pane under a one-pane cap.
          [
            1,
            "ltr",
            [
              ["paneCap", 1],
              ["openHere", 0, 0],
              ["openBeside", 0, 1, "bottom", true],
              ["close", 1],
            ],
          ],
          // Swapping visible panes can fold the focused pane.
          [
            1,
            "ltr",
            [
              ["moveTab", 1227704878, 0],
              ["autoLayout"],
              ["mergeInto", 36328729, 823977667],
              ["swapWithNext", 582149323],
            ],
          ],
          [1, "ltr", [["autoLayout"], ["tuck", 3], ["mergeInto", 0, 3], ["undo"]]],
          [
            2,
            "ltr",
            [
              ["area", 585.9999999, 0],
              ["split", 0],
              ["openBeside", 1293090159, 0, "left", false],
              ["area", 600, 415.9999999],
            ],
          ],
        ],
      },
    );
  }, 60_000);

  const unsized = (l: unknown) =>
    JSON.parse(
      JSON.stringify(l, (k, v: unknown) =>
        // Undo focuses the pane it puts back, and so shows it: which tab of a group is in front may change.
        k === "active" || k === "shown" || k === "folds" ? undefined : v,
      ),
    );
  type Tree = { id: string; type: string; scroll?: string; children?: Tree[] };
  /** The arrangement alone: panes in their groups, a plain split in a plain split of its axis flattened (one place). */
  const arrangement = (n: Tree): unknown => {
    if (!n.children) return n.id;
    const kids = n.children.flatMap((c) =>
      c.type === n.type && n.type !== "stack" && !c.scroll && !n.scroll
        ? (arrangement(c) as { c: unknown[] }).c
        : [arrangement(c)],
    );
    return { t: n.type + (n.scroll ? ":x" : ""), c: kids };
  };
  const notArea = act.filter((a) => a[0] !== "area" && a[0] !== "paneCap");

  it("close then undo puts back the arrangement, the overlay and every pane", async () => {
    await fc.assert(
      fc.property(
        fc.nat(START.length - 1),
        fc.array(notArea, { maxLength: 15 }),
        fc.nat(),
        (start, actions, k) => {
          const jali = make(start);
          try {
            for (const a of actions) {
              run(jali, a);
              vi.advanceTimersByTime(500);
            }
            const ids = L.tree.panes(jali.getLayout().root).map((p) => p.id);
            const before = unsized(jali.getLayout());
            const target = ids[k % ids.length]!;
            const ref = jali.model().pane(target)!.ref;
            if (!jali.actions.close(target).ok) return;
            vi.advanceTimersByTime(500);
            // A close of an object still open elsewhere keeps no undo entry (pruneUndo), and may drop an older one
            // about the closed pane (a tuck of it), so the stack can shrink: undo then puts back something else, even
            // an earlier pane that had this one's id.
            const top = storeOf(jali).get().undoStack.at(-1);
            const mine = (p: { id: string; ref: ObjectRef }) =>
              p.id === target && encodeRef(p.ref) === encodeRef(ref);
            if (top?.kind !== "close" || !top.closed.some((c) => mine(c.pane))) return;
            expect(jali.actions.undo().ok).toBe(true);
            vi.advanceTimersByTime(500);
            const after = unsized(jali.getLayout());
            expect(arrangement(after.root)).toEqual(arrangement(before.root));
            const empty = (o?: { tucks?: unknown[]; hidden?: unknown[] }) =>
              !o?.tucks?.length && !o?.hidden?.length;
            if (!(empty(after.overlay) && empty(before.overlay)))
              expect(after.overlay).toEqual(before.overlay);
            // Every pane as it was, but for its size where a plain split in a plain split was flattened.
            const own = (l: { root: Tree }) =>
              L.tree.panes(l.root as never).map(({ size: _s, userSized: _u, base: _b, ...p }) => p);
            expect(own(after)).toEqual(own(before));
          } finally {
            jali.destroy();
          }
        },
      ),
      {
        ...runs(100),
        examples: [
          // The second close keeps no entry (its object is open elsewhere), and the entry left is for an earlier pane
          // that had the same id: undo puts that one back.
          [
            0,
            [
              ["addTab", 0, 1],
              ["close", 1],
              ["openBeside", 0, 0, "bottom", false],
            ],
            1,
          ],
          // Merging into a tucked pane replaces the tuck with a real tab group before the close.
          [
            2,
            [
              ["tuck", 1],
              ["mergeInto", 0, 1],
            ],
            0,
          ],
          // Closing the first of two tucks at one home preserves their order on undo.
          [
            1,
            [
              ["tuck", 129210989],
              ["tuck", 0],
            ],
            1862270954,
          ],
        ],
      },
    );
  }, 60_000);

  it("right to left mirrors left to right, and resolving is pure", async () => {
    await fc.assert(
      fc.property(
        fc.nat(START.length - 1),
        fc.array(act, { maxLength: 15 }),
        dim,
        dim,
        fc.constantFrom(0, 6, 13.5),
        (start, actions, w, h, gap) => {
          const jali = make(start);
          try {
            for (const a of actions) {
              run(jali, a);
              vi.advanceTimersByTime(500);
            }
            const layout = jali.getLayout();
            // Unzoomed: a maximised pane covers the room from its corner in either direction.
            const view = L.tree.unzoom(storeOf(jali).get().view);
            const base = storeOf(jali).ctx();
            const ctx = { ...base, fit: { ...base.fit, width: w, height: h, gap } };
            const ltr = L.resolve(layout, view, { ...ctx, dir: "ltr" });
            expect(L.resolve(layout, view, { ...ctx, dir: "ltr" })).toEqual(ltr);
            const rtl = L.resolve(layout, view, { ...ctx, dir: "rtl" });
            // A row that scrolls mirrors its content within itself (resolve.ts, mirror).
            const inStrip = (id: string) => ltr.scrollers.some((sc) => sc.paneIds.includes(id));
            const width = Math.max(
              w,
              ...ltr.panes.filter((b) => !inStrip(b.id)).map((b) => b.rect.x + b.rect.width),
              ...ltr.scrollers.map((sc) => sc.rect.x + sc.rect.width),
            );
            expect(rtl.panes.map((b) => b.id)).toEqual(ltr.panes.map((b) => b.id));
            ltr.panes.forEach((b, i) => {
              const m = rtl.panes[i]!;
              expect(m.hidden).toEqual(b.hidden);
              if (b.hidden === "off") return;
              expect(m.rect.y).toBeCloseTo(b.rect.y, 6);
              expect(m.rect.width).toBeCloseTo(b.rect.width, 6);
              if (!inStrip(b.id)) expect(m.rect.x).toBeCloseTo(width - b.rect.x - b.rect.width, 6);
            });
          } finally {
            jali.destroy();
          }
        },
      ),
      runs(100),
    );
  }, 60_000);

  // The link codec, on random valid trees: unicode params, keys named like Object's own, huge and tiny sizes.
  const registry = {
    a: { kind: "a", title: () => "A", minWidth: 100, minHeight: 100 },
    "ké y": { kind: "ké y", title: () => "K", minWidth: 0, minHeight: 0 },
  } as unknown as Parameters<typeof L.decode>[1];
  const finite = (min: number, max: number) =>
    fc.double({ min, max, noNaN: true, noDefaultInfinity: true });
  const size = fc.oneof(
    fc.record({ px: finite(1e-300, 1e300) }),
    fc.record({ weight: finite(1e-300, 1e300) }),
  );
  const param = fc.oneof(
    fc.string({ unit: "grapheme", maxLength: 40 }),
    fc.string({ maxLength: 5 }),
    fc.boolean(),
    fc.double({ noNaN: true, noDefaultInfinity: true }),
    fc.integer(),
  );
  const params = fc.dictionary(
    fc.oneof(fc.string({ maxLength: 8 }), fc.constantFrom("__proto__", "constructor", "toString")),
    param,
    { maxKeys: 4 },
  );
  const optional = <T>(a: fc.Arbitrary<T>) => fc.option(a, { nil: undefined });
  const leaf = fc.record(
    {
      type: fc.constant("pane" as const),
      size,
      ref: fc.record({ kind: fc.constantFrom("a", "ké y"), params }),
      kept: optional(fc.boolean()),
      born: optional(fc.nat()),
      role: optional(fc.string({ minLength: 1, maxLength: 64 })),
      priority: optional(fc.constantFrom("primary", "supporting")),
      userSized: optional(fc.boolean()),
      base: optional(size),
    },
    { requiredKeys: ["type", "size", "ref"] },
  );
  const tree = fc.letrec<{ node: object; split: object; stack: object }>((tie) => ({
    node: fc.oneof({ depthSize: "small", withCrossShrink: true }, leaf, tie("split"), tie("stack")),
    split: fc.record({
      type: fc.constantFrom("row", "column"),
      size,
      children: fc.array(tie("node"), { minLength: 1, maxLength: 4 }),
    }),
    stack: fc.record({
      type: fc.constant("stack"),
      size,
      children: fc.array(leaf, { minLength: 1, maxLength: 4 }),
    }),
  })).node;
  const withIds = (t: object) => {
    let n = 0;
    const walk = (t: Record<string, unknown>): Record<string, unknown> => {
      const out: Record<string, unknown> = { id: `n${n++}` };
      for (const [k, v] of Object.entries(t)) if (v !== undefined) out[k] = v;
      if (Array.isArray(t.children)) {
        const kids = t.children.map(walk);
        out.children = kids;
        if (t.type === "stack") out.active = kids[kids.length - 1]!.id;
      }
      return out;
    };
    return walk(t as Record<string, unknown>);
  };

  it("a link decodes to the layout it encodes, and encodes again the same", async () => {
    await fc.assert(
      fc.property(tree, (t) => {
        const layout = { version: 1 as const, root: withIds(t) } as unknown as Parameters<
          typeof L.encode
        >[0];
        if (!L.validate(layout, registry).ok) return;
        const text = L.encode(layout);
        const back = L.decode(text, registry);
        expect(back).not.toBeNull();
        expect(L.encode(back!)).toBe(text);
        expect(JSON.parse(JSON.stringify(back))).toEqual(JSON.parse(JSON.stringify(layout)));
      }),
      runs(500),
    );
  });

  it("a pane's address decodes to its object", async () => {
    // Any text, lone surrogates included; a param's name is never empty (`decodeRef` reads `=x` as no name).
    const text = fc.string({ unit: "binary", maxLength: 12 }).filter((s) => s.length > 0);
    const value = fc.oneof(
      text,
      fc.boolean(),
      fc.double({ noNaN: true, noDefaultInfinity: true }),
      fc.integer(),
    );
    await fc.assert(
      fc.property(text, fc.dictionary(text, value, { maxKeys: 4 }), (kind, params) => {
        const back = decodeRef(encodeRef({ kind, params }));
        expect(back?.kind).toBe(kind);
        expect(Object.keys(back!.params)).toEqual(Object.keys(params));
        // -0 reads back as 0.
        for (const k of Object.keys(params))
          expect(back!.params[k] === params[k] || Object.is(back!.params[k], params[k])).toBe(true);
      }),
      runs(1000),
    );
  });

  const share = fc.record({
    size: fc.oneof(fc.record({ px: finite(1, 5000) }), fc.record({ weight: finite(0.001, 1000) })),
    min: finite(0, 800),
    comfortable: optional(finite(0, 1200)),
    max: optional(finite(0, 2000)),
  }) as fc.Arbitrary<Share>;
  const mode = fc.constantFrom<"flex" | "weights">("flex", "weights");

  it("shares fill the room, or the minimums where they need more, and keep every minimum", async () => {
    await fc.assert(
      fc.property(
        fc.array(share, { minLength: 1, maxLength: 7 }),
        finite(0, 6000),
        mode,
        (items, room, m) => {
          const v = shares(items, room, m);
          const least = items.reduce((s, i) => s + i.min, 0);
          expect(Math.abs(v.reduce((a, b) => a + b, 0) - Math.max(room, least))).toBeLessThan(
            1e-6 * Math.max(1, room),
          );
          v.forEach((x, i) => expect(x).toBeGreaterThanOrEqual(items[i]!.min - 1e-9));
        },
      ),
      runs(1000),
    );
  });

  it("more room never makes a share smaller", async () => {
    await fc.assert(
      fc.property(
        fc.array(share, { minLength: 1, maxLength: 6 }),
        finite(0, 6000),
        finite(0, 2000),
        mode,
        (items, room, more, m) => {
          const a = shares(items, room, m);
          const b = shares(items, room + more, m);
          a.forEach((x, i) => expect(b[i]!).toBeGreaterThanOrEqual(x - 1e-6));
        },
      ),
      runs(1000),
    );
  });
});
