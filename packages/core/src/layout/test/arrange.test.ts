/**
 * Auto layout (ops/arrange.ts), issue #9: the ids it names never meet those of a row that scrolls it keeps, a narrow
 * room keeps every pane of a linked chain, and an arrangement it already has still puts back what was tucked or folded.
 */
import { describe, expect, it } from "vite-plus/test";
import { arrange } from "../ops/arrange";
import { pane, row, toLayout } from "../build";
import { validate } from "../codec/validate";
import { decode, encode } from "../codec/codec";
import * as tree from "../tree/tree";
import type { KindRegistry, Layout, LayoutContext } from "../types";

const kinds: KindRegistry = {
  list: { kind: "list", minWidth: 320, minHeight: 120, title: () => "List" },
  detail: { kind: "detail", minWidth: 320, minHeight: 120, title: () => "Detail" },
  day: { kind: "day", minWidth: 300, minHeight: 200, title: () => "Day" },
};
const ctx = (width = 1440, height = 900): LayoutContext => ({
  fit: { width, height, gap: 6, kinds },
  paneCap: 8,
});
const ids = (l: Layout) => tree.nodes(l.root).map((n) => n.id);
const day = (n: number) => pane({ kind: "day", params: { n } }, { id: `d${n}` });

describe("auto layout", () => {
  it("names no node as a row that scrolls it keeps is named", () => {
    const layout = toLayout(
      row(
        { id: "outer" },
        row({ id: "row-1", scroll: "x" }, day(1), day(2)),
        pane({ kind: "list", params: {} }, { id: "c" }),
      ),
    );
    const next = arrange(layout, ctx());
    expect(new Set(ids(next)).size).toBe(ids(next).length);
    expect(validate(next, kinds)).toEqual({ ok: true });
    expect(decode(encode(next), kinds)).not.toBeNull();
  });

  it("narrower than a list, keeps its linked detail as a tab of it", () => {
    const layout = toLayout(
      row(
        { id: "outer" },
        pane({ kind: "list", params: {} }, { id: "list" }),
        pane({ kind: "detail", params: {} }, { id: "detail", linkedTo: "list" }),
      ),
    );
    const next = arrange(layout, ctx(280));
    expect(next).not.toBe(layout);
    expect(next.root).toMatchObject({ type: "stack" });
    expect(tree.panes(next.root).map((p) => p.id)).toEqual(["list", "detail"]);
  });

  it("in the arrangement it already has, still puts back what is tucked and folded", () => {
    const layout = toLayout(
      row(
        { id: "outer" },
        pane({ kind: "list", params: {} }, { id: "a" }),
        pane({ kind: "list", params: {} }, { id: "b" }),
      ),
    );
    const arranged = arrange(layout, ctx());
    expect(arrange(arranged, ctx())).toBe(arranged);
    const tucked: Layout = {
      ...arranged,
      overlay: { tucks: [{ pane: "b", home: "a", seq: 1 }], folds: [], shown: {} },
    };
    const next = arrange(tucked, ctx());
    expect(next).not.toBe(tucked);
    expect(next.root).toEqual(arranged.root);
    expect(next.overlay?.tucks ?? []).toEqual([]);
    expect(arrange(next, ctx())).toBe(next);
  });
});
