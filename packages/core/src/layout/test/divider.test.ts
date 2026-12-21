import { context as ctx, stripBase, fit, freeze, layout, pane, view } from "./fixtures";
import { describe, expect, it } from "vite-plus/test";
import * as core from "..";
import { dividerPreview } from "../engine";
import { find } from "../tree/tree";
import type { Layout, PaneNode, ResolvedLayout } from "../types";

describe("dividers", () => {
  it("remembers pre-drag preset proportions for double-click reset", () => {
    const tree = layout(
      pane("a", "small", { size: { weight: 2 } }),
      pane("b", "small", { size: { weight: 3 } }),
    );
    const resized = core.resizeDivider(tree, "root", 0, 50, ctx(fit(1006)));
    const reset = core.resetDivider(resized, "root", 0, ctx(fit(1006)));
    expect(stripBase(reset)).toEqual(tree);
  });
  it("resizes grouped neighbours after the context fold and resets their sizes", () => {
    const tree = layout(
      pane("a", "list"),
      pane("b", "record", { linkedTo: "a" }),
      pane("c", "inspector", { linkedTo: "b" }),
    );
    const initial = core.resolve(tree, view(), ctx(fit(1000)));
    expect(initial.dividers[0]!.neighbours).toEqual([["a"], ["b", "c"]]);
    const resized = core.resizeDivider(tree, "root", 0, 20, ctx(fit(1000)));
    const after = core.resolve(resized, view(), ctx(fit(1000)));
    expect(after.dividers[0]!.value).toBe(initial.dividers[0]!.value + 20);
    expect(find(resized.root, "a")!.userSized).toBe(true);
    expect(find(resized.root, "b")!.userSized).toBe(true);
    expect(find(resized.root, "c")!.userSized).toBe(true);
    expect(
      core.resolve(core.resetDivider(resized, "root", 0, ctx(fit(1000))), view(), ctx(fit(1000))),
    ).toEqual(initial);
    // Unfolding clamps the saved preferences at each pane's original minimum.
    const wide = core.resolve(resized, view(), ctx(fit(1920)));
    for (const box of wide.panes)
      expect(box.rect.width).toBeGreaterThanOrEqual(
        fit().kinds[(find(tree.root, box.id) as PaneNode).ref.kind]!.minWidth,
      );
  });
  it.each([
    [-10000, 320, 880],
    [10000, 720, 480],
    [100, 700, 500],
  ])("clamps delta %s at both neighbours' minima and marks userSized", (delta, left, right) => {
    const tree = freeze(layout(pane("a", "list"), pane("b", "record")));
    const resized = core.resizeDivider(tree, "root", 0, delta, ctx(fit(1206)));
    // Dragged sizes are proportions (weights averaging 1), so the split keeps filling its space.
    const w = (id: string) => (find(resized.root, id)!.size as { weight: number }).weight;
    expect(find(resized.root, "a")!.userSized).toBe(true);
    expect(find(resized.root, "b")!.userSized).toBe(true);
    expect(w("a")).toBeCloseTo((2 * left) / (left + right), 9);
    expect(w("b")).toBeCloseTo((2 * right) / (left + right), 9);
    const widths = core.resolve(resized, view(), ctx(fit(1206))).panes.map((p) => p.rect.width);
    expect(widths[0]).toBeCloseTo(left, 6);
    expect(widths[1]).toBeCloseTo(right, 6);
  });
  it("stores a dragged split as weights around 1, not pixels (finding 31)", () => {
    const tree = freeze(layout(pane("a", "list"), pane("b", "record"), pane("c", "small")));
    const resized = core.resizeDivider(tree, "root", 0, 40, ctx(fit(1500)));
    const weights = ["a", "b", "c"].map(
      (id) => (find(resized.root, id)!.size as { weight: number }).weight,
    );
    expect(weights.reduce((x, y) => x + y, 0)).toBeCloseTo(3, 9);
    for (const w of weights) expect(w).toBeLessThan(3);
  });
  it("resizes column splits; a drag on a row split may pass a soft maxWidth", () => {
    const tree = layout({
      id: "col",
      type: "column",
      size: { weight: 1 },
      children: [pane("a"), pane("b")],
    });
    const resized = core.resizeDivider(tree, "col", 0, 10000, ctx(fit(1000, 406)));
    expect(find(resized.root, "a")!.size).toEqual({ weight: 1.6 });
    expect(find(resized.root, "b")!.size).toEqual({ weight: 0.4 });
    const options = {
      ...fit(806),
      kinds: { ...fit().kinds, small: { ...fit().kinds.small!, maxWidth: 600 } },
    };
    // Was 600 (a hard max). The person's size wins over the kind's preference; only b's minimum (100) stops the drag.
    expect(
      find(
        core.resizeDivider(layout(pane("a"), pane("b")), "root", 0, 10000, ctx(options)).root,
        "a",
      )!.size,
    ).toEqual({ weight: 1.75 });
  });
  it("resets just the two neighbours to equal default weights", () => {
    const tree = layout(
      pane("a", "small", { size: { px: 200 }, userSized: true }),
      pane("b", "small", { size: { px: 400 }, userSized: true }),
      pane("c", "small", { size: { px: 500 }, userSized: true }),
    );
    const reset = core.resetDivider(tree, "root", 0, ctx());
    expect(find(reset.root, "a")!.size).toEqual({ weight: 1 });
    expect(find(reset.root, "b")!.userSized).toBeUndefined();
    expect(find(reset.root, "c")).toEqual(find(tree.root, "c"));
  });
  it("keeps filling the row after a drag when a sibling closes or the window widens", () => {
    const tree = freeze(layout(pane("a", "list"), pane("b", "record")));
    const resized = core.resizeDivider(tree, "root", 0, 100, ctx(fit(1206)));
    const wider = core.resolve(resized, view(), ctx(fit(1806))).panes.map((p) => p.rect.width);
    expect(wider[0]! + wider[1]! + 6).toBeCloseTo(1806, 0);
    expect(wider[0]! / wider[1]!).toBeCloseTo(700 / 500, 1);
  });
  it("never tucks the last pane on screen", () => {
    const tree = layout(pane("a"), pane("b"));
    const one = core.tuck(tree, view(), "a", ctx(fit()));
    if (!one.ok) throw new Error("expected a tuck");
    expect(core.canTuck(one.layout, "b", ctx(fit()))).toEqual({ ok: false, reason: "tab" });
    expect(core.canTuck(layout(pane("a")), "a", ctx(fit()))).toEqual({ ok: false, reason: "last" });
  });
  it("ignores missing dividers and nonfinite deltas", () => {
    const tree = layout(pane("a"), pane("b"));
    expect(core.resizeDivider(tree, "missing", 0, 16, ctx(fit()))).toEqual(tree);
    expect(core.resizeDivider(tree, "root", 99, 16, ctx(fit()))).toEqual(tree);
    expect(core.resizeDivider(tree, "root", 0, NaN, ctx(fit()))).toEqual(tree);
    expect(core.resetDivider(tree, "missing", 0, ctx())).toEqual(tree);
  });
  it("a kind with no minimum is dragged to the edge and the layout stays valid (#12)", () => {
    const zero = {
      ...fit(1006).kinds,
      bare: { kind: "bare", minWidth: 0, minHeight: 0, title: () => "Bare" },
    };
    const c = ctx({ ...fit(1006), kinds: zero });
    const tree = layout(pane("a", "bare"), pane("b", "bare"));
    for (const delta of [-5000, 5000]) {
      const r = core.resizeDivider(tree, "root", 0, delta, c);
      expect(core.validate(r, zero)).toEqual({ ok: true });
    }
    const strip: Layout = {
      version: 1,
      root: {
        id: "s",
        type: "row",
        scroll: "x",
        size: { weight: 1 },
        children: [pane("a", "bare"), pane("b", "bare")],
      },
    };
    expect(core.validate(core.resizeDivider(strip, "s", 0, -5000, c), zero)).toEqual({ ok: true });
  });
});

describe("a divider beside a tucked stack", () => {
  const column = (...children: PaneNode[]): Layout => ({
    version: 1,
    root: { id: "root", type: "column", size: { weight: 1 }, children },
  });
  const tucked = (tree: Layout, ...tucks: [pane: string, home: string][]): Layout => ({
    ...tree,
    overlay: {
      tucks: tucks.map(([p, home], i) => ({ pane: p, home, seq: i + 1 })),
      folds: [],
      shown: {},
    },
  });
  const box = (r: ResolvedLayout, id: string) =>
    r.panes.find((p) => p.id === id && !p.hidden)!.rect;

  // The column people get from splitting the course's tabs: four panes whose minimums don't fit its height, two of
  // them tucked behind the second, one of those from beyond the pane under the stack.
  it("moves with the pointer in a column whose panes don't fit untucked", () => {
    const f = fit(1000, 700);
    const tree = freeze(
      tucked(
        column(pane("a", "record"), pane("b", "record"), pane("c", "record"), pane("d", "record")),
        ["d", "b"],
        ["a", "b"],
      ),
    );
    const before = core.resolve(tree, view("b"), ctx(f));
    const d = before.dividers.find((v) => v.parentId === "root")!;
    expect(d.neighbours).toEqual([["a", "b", "d"], ["c"]]);
    for (const delta of [-3, -60, -200]) {
      const after = core.resolve(
        core.resizeDivider(tree, "root", d.index, delta, ctx(f)),
        view("b"),
        ctx(f),
      );
      expect(box(after, "b").height, `stack after ${delta}`).toBeCloseTo(
        box(before, "b").height + delta,
        6,
      );
      expect(box(after, "c").height, `below after ${delta}`).toBeCloseTo(
        box(before, "c").height - delta,
        6,
      );
    }
  });

  it("starts where it is drawn: no jump on the first pixel of a drag", () => {
    const f = fit(1400, 800);
    const tree = freeze(
      tucked(
        layout(pane("a", "list"), pane("b", "list", { size: { weight: 2 } }), pane("c", "list")),
        ["a", "b"],
      ),
    );
    const before = core.resolve(tree, view("b"), ctx(f));
    const d = before.dividers.find((v) => v.parentId === "root")!;
    expect(d.neighbours).toEqual([["a", "b"], ["c"]]);
    for (const delta of [-3, 3, -120]) {
      const after = core.resolve(
        core.resizeDivider(tree, "root", d.index, delta, ctx(f)),
        view("b"),
        ctx(f),
      );
      expect(box(after, "b").width, `stack after ${delta}`).toBeCloseTo(
        box(before, "b").width + delta,
        6,
      );
      expect(box(after, "c").width, `beside after ${delta}`).toBeCloseTo(
        box(before, "c").width - delta,
        6,
      );
    }
  });

  it("shares the stack's new size among its panes as they were untucked, so a put back pane isn't squeezed", () => {
    const f = fit(1800, 800);
    const tree = freeze(
      layout(pane("a", "list"), pane("b", "list", { size: { weight: 2 } }), pane("c", "list")),
    );
    const open = core.resolve(tree, view("b"), ctx(f));
    const t = core.tuck(tree, view("a"), "a", ctx(f));
    if (!t.ok) throw new Error("expected a tuck");
    const d = core.resolve(t.layout, t.view, ctx(f)).dividers.find((v) => v.parentId === "root")!;
    const resized = core.resizeDivider(t.layout, "root", d.index, -60, ctx(f));
    const back = core.putBack(resized, t.view, "a", ctx(f));
    if (!back.ok) throw new Error("expected a put back");
    const after = core.resolve(back.layout, back.view, ctx(f));
    expect(box(after, "a").width / box(after, "b").width).toBeCloseTo(
      box(open, "a").width / box(open, "b").width,
      2,
    );
  });
});

describe("dividerPreview", () => {
  it("matches full resizeDivider + resolve for nested row and column splits in LTR and RTL", () => {
    const nested: Layout = {
      version: 1,
      root: {
        id: "root",
        type: "row",
        size: { weight: 1 },
        children: [
          {
            id: "left",
            type: "column",
            size: { weight: 1 },
            children: [pane("a"), pane("b")],
          },
          pane("c"),
          pane("d"),
        ],
      },
    };
    for (const dir of ["ltr", "rtl"] as const) {
      const c = { ...ctx(fit(1212, 806)), dir };
      const initial = core.resolve(nested, view(), c);
      const d0 = initial.dividers.find((d) => d.parentId === "root" && d.index === 0)!;
      const preview = dividerPreview(nested, c, d0)!;
      expect(preview).toBeTypeOf("function");

      for (const delta of [-120, 0, 80, -10000, 10000]) {
        const sub = preview(d0.value + delta);
        const full = core.resolve(core.resizeDivider(nested, "root", 0, delta, c), view(), c);
        expect(sub.panes.map((p) => p.id)).toEqual(["a", "b", "c"]);
        for (const box of sub.panes) {
          const expected = full.panes.find((p) => p.id === box.id)!;
          expect(box.rect.x).toBeCloseTo(expected.rect.x, 6);
          expect(box.rect.y).toBeCloseTo(expected.rect.y, 6);
          expect(box.rect.width).toBeCloseTo(expected.rect.width, 6);
          expect(box.rect.height).toBeCloseTo(expected.rect.height, 6);
        }
        const dragged = sub.dividers.find((d) => d.parentId === "root" && d.index === 0)!;
        const expectedDivider = full.dividers.find((d) => d.parentId === "root" && d.index === 0)!;
        expect(dragged.value).toBeCloseTo(expectedDivider.value, 6);
        expect(dragged.rect.x).toBeCloseTo(expectedDivider.rect.x, 6);
        expect(dragged.rect.width).toBeCloseTo(expectedDivider.rect.width, 6);
      }

      // Column divider inside the left branch also matches full resolution.
      const colD0 = initial.dividers.find((d) => d.parentId === "left" && d.index === 0)!;
      const colPreview = dividerPreview(nested, c, colD0)!;
      const colSub = colPreview(colD0.value + 50);
      const colFull = core.resolve(core.resizeDivider(nested, "left", 0, 50, c), view(), c);
      expect(colSub.panes.map((p) => p.id)).toEqual(["a", "b"]);
      for (const box of colSub.panes) {
        const expected = colFull.panes.find((p) => p.id === box.id)!;
        expect(box.rect.y).toBeCloseTo(expected.rect.y, 6);
        expect(box.rect.height).toBeCloseTo(expected.rect.height, 6);
      }
    }
  });

  it("falls back when folding crosses the canonical split", () => {
    const tree = layout({
      id: "root",
      type: "column",
      size: { weight: 1 },
      children: [
        {
          id: "top",
          type: "column",
          size: { weight: 1 },
          children: [pane("a", "list"), pane("b", "small")],
        },
        {
          id: "bottom",
          type: "row",
          size: { weight: 1 },
          children: [pane("c", "record"), pane("d", "wide"), pane("e", "list")],
        },
      ],
    });
    const c = ctx(fit(1000, 600));
    const initial = core.resolve(tree, view(), c);
    const divider = initial.dividers.find((d) => d.parentId === "root")!;
    expect(initial.stacks.length).toBeGreaterThan(0);
    // A direct 100px drag would show 254px, but the full resize resolves to about 351px.
    expect(dividerPreview(tree, c, divider)).toBeUndefined();
  });

  it("returns undefined for tucked layouts, scrolling rows, or missing splits", () => {
    const c = ctx(fit(1206, 800));
    const tucked = core.tuck(layout(pane("a"), pane("b"), pane("c")), view(), "a", c);
    if (!tucked.ok) throw new Error("expected a tuck");
    const td = core.resolve(tucked.layout, tucked.view, c).dividers[0]!;
    expect(dividerPreview(tucked.layout, c, td)).toBeUndefined();

    const strip: Layout = {
      version: 1,
      root: {
        id: "s",
        type: "row",
        scroll: "x",
        size: { weight: 1 },
        children: [pane("a", "list"), pane("b", "record"), pane("c", "record")],
      },
    };
    const sd = core.resolve(strip, view(), c).dividers[0]!;
    expect(dividerPreview(strip, c, sd)).toBeUndefined();

    const plain = layout(pane("a"), pane("b"));
    const pd = core.resolve(plain, view(), c).dividers[0]!;
    expect(dividerPreview(plain, c, { ...pd, parentId: "missing" })).toBeUndefined();
    expect(dividerPreview(plain, c, { ...pd, index: 99 })).toBeUndefined();
  });
});
