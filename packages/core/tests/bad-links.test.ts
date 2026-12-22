/** A layout written by hand whose links go nowhere says so in development (J015). */
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { column, pane, row, tabs, toLayout } from "../src/layout/build";

const ref = (id: number) => ({ kind: "order", params: { id } });
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => (warn = vi.spyOn(console, "warn").mockImplementation(() => {})));
afterEach(() => vi.restoreAllMocks());
const said = () => warn.mock.calls.map((c: unknown[]) => String(c[0]));

it("names the pane, the link and the ids there are", () => {
  toLayout(
    row(
      pane(ref(1), { id: "orders" }),
      pane(ref(2), { id: "detail", linkedTo: "order-list", follows: true }),
    ),
  );
  expect(said()).toHaveLength(1);
  expect(said()[0]).toContain("Jali J015: ");
  expect(said()[0]).toContain(
    'pane "detail" has linkedTo: "order-list", and no pane has that id (there are: orders, detail)',
  );
});

it("says follows needs linkedTo", () => {
  toLayout(row(pane(ref(1), { id: "orders" }), pane(ref(2), { id: "detail", follows: true })));
  expect(said()[0]).toContain(
    'pane "detail" has follows: true and no linkedTo, so it follows nothing',
  );
});

it("a group's id is no pane's", () => {
  toLayout(
    row(column({ id: "side" }, ref(1), ref(3)), pane(ref(2), { id: "detail", linkedTo: "side" })),
  );
  expect(said()).toHaveLength(1);
});

it("is silent when the links are right, wherever the panes are, and says each thing once", () => {
  toLayout(
    row(
      tabs(pane(ref(1), { id: "orders" }), ref(4)),
      column(pane(ref(2), { linkedTo: "orders", follows: true }), ref(3)),
    ),
  );
  expect(said()).toEqual([]);
  const bad = () => toLayout(row(ref(1), pane(ref(2), { id: "again", linkedTo: "nowhere" })));
  bad();
  bad();
  expect(said()).toHaveLength(1);
});
