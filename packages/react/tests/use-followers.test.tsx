/**
 * `useFollowers(id)` (Netrunner FINDINGS, Packets): the panes that follow a source's selection, so a source can ask
 * whether anything beside it shows what it selects. A plain link or a kept detail doesn't follow.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row, type PaneOf } from "@jali/core";
import { JaliRoot, definePane, useFollowers } from "@jali/react";
import { noUrl } from "./features";

afterEach(cleanup);

const seen: (readonly PaneOf[])[] = [];
const List = () => {
  seen.push(useFollowers("list"));
  return null;
};
const list = definePane("list", { title: "List", Component: List });
const item = definePane("item", { params: { n: Number }, title: "Item", Component: () => null });

describe("useFollowers", () => {
  it("lists the panes following a source, and not one kept", () => {
    const jali = createJali({
      panes: [list, item],
      layout: row(
        pane(list(), { id: "list" }),
        pane(item({ n: 1 }), { id: "detail", linkedTo: "list", follows: true }),
        pane(item({ n: 2 }), { id: "plain", linkedTo: "list" }),
        pane(item({ n: 3 }), { id: "other" }),
      ),
      features: noUrl(),
      storage: memoryStorage(),
      size: { width: 1600, height: 800 },
      moveFocus: false,
    });
    render(<JaliRoot jali={jali} />);
    expect(seen.at(-1)?.map((p) => p.id)).toEqual(["detail"]);
    act(() => void jali.actions.setKept("detail", true));
    expect(seen.at(-1)).toEqual([]);
  });
});
