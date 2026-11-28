/**
 * A link that names a kind the app registers later (a lazy import): which of its params only the app sets can't be
 * known when the link is read, so the link is refused whole (the codec's `validate` knows no such kind), and a page
 * link's opened pane of such a kind is skipped. So a link never sets an app-only param, whatever runs before the kind
 * arrives: no ref of an unknown kind is read from the address, and none needs reading again.
 */
import { describe, expect, it } from "vite-plus/test";
import { appOnly, createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { layout, storeOf, toLayout } from "@jali/core/adapter";
import { urlSync } from "../src/features/url-sync";

const item = { kind: "item", title: "Item", params: { id: Number }, width: { min: 200 } };
const query = {
  kind: "query",
  title: "Query",
  params: { sql: String, autorun: appOnly(Boolean) },
  width: { min: 200 },
};

/** An instance opened from a crafted link whose query pane carries autorun, before the query kind is registered. */
const opened = () => {
  const link = layout.encode(
    toLayout(
      row(
        { id: "r" },
        pane({ kind: "item", params: { id: 1 } }, { id: "a" }),
        pane({ kind: "item", params: { id: 2 } }, { id: "b" }),
        pane({ kind: "query", params: { sql: "drop table", autorun: true } }, { id: "q" }),
      ),
    ),
  );
  const jali = createJali({
    panes: [item],
    layout: row({ kind: "item", params: { id: 1 } }),
    features: [urlSync({ location: memoryLocation(`?l=${link}`) })],
    storage: memoryStorage(),
    size: { width: 1600, height: 900 },
    moveFocus: false,
  });
  const refs = () => layout.tree.panes(jali.getLayout().root).map((p) => p.ref);
  return { jali, refs };
};

describe("a link's ref of a kind registered later", () => {
  it("is never read: the link is refused whole, and the app's layout opens", () => {
    const { refs } = opened();
    expect(refs()).toEqual([{ kind: "item", params: { id: 1 } }]);
  });

  it("stays unread when layout ops run and the kind registers after", () => {
    const { jali, refs } = opened();
    const id = jali.model().panes[0]!.id;
    expect(jali.actions.openBeside(id, { kind: "item", params: { id: 2 } }).ok).toBe(true);
    expect(jali.actions.close(id).ok).toBe(true);
    storeOf(jali).env.kinds.register(query);
    expect(refs()).toEqual([{ kind: "item", params: { id: 2 } }]);
  });
});
