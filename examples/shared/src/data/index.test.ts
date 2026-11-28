import { beforeAll, describe, expect, it } from "vite-plus/test";
import { createDataLayer } from "./index";
import { QueryObserver } from "@tanstack/react-query";
import { testDataset } from "./testing";

describe("data layer", () => {
  const layer = createDataLayer(testDataset);
  const { api, keys, queryClient } = layer;
  beforeAll(() => api.ready(), 30000);
  it("loads catalog metadata and counts", async () => {
    const catalog = await api.catalog();
    const orders = catalog.find((t) => t.name === "orders")!;
    expect(orders.rowCount).toBe(40);
    expect(orders.columns.find((c) => c.name === "customer_id")).toMatchObject({
      nullable: false,
      references: { table: "customers", column: "id" },
    });
    expect(catalog.find((t) => t.name === "customers")!.referencedBy).toContainEqual({
      table: "orders",
      column: "customer_id",
    });
  });
  it("filters text by what it contains, ignoring case; numbers and relations exactly", async () => {
    const proc = await api.rows("orders", { contains: { status: "PROC" }, limit: 1000 });
    expect(proc.total).toBeGreaterThan(0);
    expect(proc.rows.every((r) => r.status === "processing")).toBe(true);
    // The typed text's own wildcards match only themselves.
    expect((await api.rows("orders", { contains: { status: "%" } })).total).toBe(0);
    expect((await api.rows("orders", { contains: { status: "_" } })).total).toBe(0);
    const both = await api.rows("orders", {
      where: { customer_id: 1 },
      contains: { status: "d" },
      limit: 1000,
    });
    expect(both.rows.every((r) => r.customer_id === 1 && String(r.status).includes("d"))).toBe(
      true,
    );
    await expect(api.rows("orders", { contains: { "no such": "x" } })).rejects.toThrow(
      "Invalid filter column",
    );
  });
  it("lists the rows that point at a record, a composite key whole; what it points at is its key columns", async () => {
    const customer = await api.record("customers", "1");
    expect(await api.related("customers", customer!)).toEqual([
      { label: "Orders by this customer", table: "orders", where: { customer_id: 1 }, count: 2 },
    ]);
    const order = await api.record("orders", "21");
    expect(await api.related("orders", order!)).toEqual([
      {
        label: "Order items by this order",
        table: "order_items",
        where: { order_id: 21, customer_id: 1 },
        count: 2,
      },
    ]);
    // An order's customer is its key column, not a list: the catalog says which record it names.
    const orders = (await api.catalog()).find((t) => t.name === "orders")!;
    expect(orders.columns.find((c) => c.name === "customer_id")?.linksTo).toBe("customers");
    const items = (await api.catalog()).find((t) => t.name === "order_items")!;
    expect(items.columns.find((c) => c.name === "order_id")?.linksTo).toBe("orders");
    expect(items.columns.find((c) => c.name === "customer_id")?.linksTo).toBeUndefined();
  });
  it("invalidates affected entities and lists without touching others", async () => {
    const opts = { where: { customer_id: 11 } };
    const customer = await queryClient.fetchQuery({
      queryKey: keys.record("customers", "11"),
      queryFn: () => api.record("customers", "11"),
    });
    await queryClient.fetchQuery({
      queryKey: keys.related("customers", "11"),
      queryFn: () => api.related("customers", customer!),
    });
    await queryClient.fetchQuery({
      queryKey: keys.rows("customers", {}),
      queryFn: () => api.rows("customers", {}),
    });
    await queryClient.fetchQuery({
      queryKey: keys.rows("orders", opts),
      queryFn: () => api.rows("orders", opts),
    });
    await queryClient.fetchQuery({
      queryKey: keys.rows("notes", {}),
      queryFn: () => api.rows("notes", {}),
    });
    await layer.invalidateEntities(await api.updateRow("customers", "11", { name: "Changed" }));
    for (const k of [
      keys.record("customers", "11"),
      keys.related("customers", "11"),
      keys.rows("customers", {}),
      keys.rows("orders", opts),
    ])
      expect(queryClient.getQueryState(k)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(keys.rows("notes", {}))?.isInvalidated).toBe(false);
  });
  it("shares result slices and updates identifiable rows without rerunning SQL", async () => {
    const handle = await api.run("SELECT * FROM customers WHERE id = 11");
    const before = layer.stats();
    expect(api.resultRows(handle.runId, 0, 1)[0]?.name).toBe("Changed");
    expect(api.resultRows(handle.runId, 0, 1)[0]).toBe(api.resultRows(handle.runId, 0, 1)[0]);
    expect(layer.stats().fetches).toBe(before.fetches);
    expect(layer.stats().cacheHits).toBeGreaterThan(before.cacheHits);
    await api.updateRow("customers", "11", { name: "Again" });
    expect(api.resultRows(handle.runId, 0, 1)[0]?.name).toBe("Again");
  });
  it("invalidates exactly the dependent queries and refetches mounted lists once each", async () => {
    const customer = await api.record("customers", "1");
    const cases = [
      {
        key: keys.record("customers", "1"),
        fn: () => api.record("customers", "1"),
        affected: true,
      },
      {
        key: keys.related("customers", "1"),
        fn: () => api.related("customers", customer!),
        affected: true,
      },
      {
        key: keys.record("customers", "2"),
        fn: () => api.record("customers", "2"),
        affected: false,
      },
      ...(["customers", "orders", "order_items", "notes"] as const).flatMap((table) =>
        [{ limit: 2 }, { limit: 2, offset: 2 }].map((opts) => ({
          key: keys.rows(table, opts),
          fn: () => api.rows(table, opts),
          affected: table === "customers" || table === "orders",
          mounted: true,
        })),
      ),
    ];
    const unsubscribers: (() => void)[] = [];
    for (const item of cases) {
      await queryClient.fetchQuery<unknown>({ queryKey: item.key, queryFn: item.fn });
      if ("mounted" in item && item.mounted) {
        const observer = new QueryObserver<unknown>(queryClient, {
          queryKey: item.key,
          queryFn: item.fn,
        });
        unsubscribers.push(observer.subscribe(() => {}));
      }
    }
    const beforeRows = queryClient.getQueryData<{ rows: Record<string, unknown>[] }>(
      keys.rows("customers", { limit: 2 }),
    )!.rows;
    const handle = await api.run("SELECT * FROM customers ORDER BY id LIMIT 2");
    const beforeResult = api.resultRows(handle.runId, 0, 2);
    const changed = await api.updateRow("customers", "1", { name: "Customer one edited" });
    const afterResult = api.resultRows(handle.runId, 0, 2);
    expect(afterResult[0]).not.toBe(beforeResult[0]);
    expect(beforeResult[0]!.name).not.toBe(afterResult[0]!.name);
    expect(afterResult[1]).toBe(beforeResult[1]);
    const invalidated = new Set<string>();
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "invalidate")
        invalidated.add(event.query.queryHash);
    });
    const beforeFetches = layer.stats().fetches;
    await layer.invalidateEntities(changed);
    expect(layer.stats().fetches - beforeFetches).toBe(
      cases.filter((c) => c.affected && "mounted" in c && c.mounted).length,
    );
    for (const item of cases)
      expect(
        invalidated.has(
          queryClient.getQueryCache().find({ queryKey: item.key, exact: true })!.queryHash,
        ),
      ).toBe(item.affected);
    const afterRows = queryClient.getQueryData<{ rows: Record<string, unknown>[] }>(
      keys.rows("customers", { limit: 2 }),
    )!.rows;
    expect(afterRows[0]).not.toBe(beforeRows[0]);
    expect(afterRows[1]).toBe(beforeRows[1]);
    unsubscribe();
    unsubscribers.forEach((unsubscribe) => unsubscribe());
  });
  it("orders by primary key by default and validates explicit ordering", async () => {
    expect((await api.rows("customers", { limit: 3 })).rows.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(
      (await api.rows("customers", { orderBy: "id DESC", limit: 3 })).rows.map((r) => r.id),
    ).toEqual([20, 19, 18]);
    const composite = (await api.rows("order_items", { limit: 10 })).rows;
    expect(composite.map((r) => [r.order_id, r.line_number])).toEqual(
      [...composite]
        .sort(
          (a, b) =>
            Number(a.order_id) - Number(b.order_id) ||
            Number(a.line_number) - Number(b.line_number),
        )
        .map((r) => [r.order_id, r.line_number]),
    );
    await expect(
      api.rows("customers", { orderBy: "id DESC; DROP TABLE customers" }),
    ).rejects.toThrow("Invalid orderBy");
    await expect(api.rows("customers", { orderBy: "nonexistent" })).rejects.toThrow(
      "Invalid orderBy",
    );
  });
  it("keys a row of a composite key by its columns in the key's order", async () => {
    const line = await api.record("order_items", "3:2");
    expect(line).toMatchObject({ order_id: 3, line_number: 2 });
    expect(await api.updateRow("order_items", "3:2", { quantity: 5 })).toEqual([
      { table: "order_items", id: "3:2" },
    ]);
  });

  it("a result let go is read again where a pane shows it, and says so", async () => {
    // Two results of 60,000 rows are past the budget (100,000): the first is let go once the second is kept.
    const big = "select n from generate_series(1, 60000) as n";
    const first = await api.run(big);
    const page = new QueryObserver(queryClient, {
      queryKey: keys.resultPage(first.runId, 0, 10),
      queryFn: () => api.resultRows(first.runId, 0, 10),
    });
    const seen: unknown[] = [];
    const off = page.subscribe((r) => seen.push(r.error ?? r.data));
    await expect.poll(() => page.getCurrentResult().data?.length).toBe(10);
    await api.run(big);
    await expect.poll(() => page.getCurrentResult().error?.name).toBe("UnknownRun");
    expect((page.getCurrentResult().error as { why?: string }).why).toBe("let-go");
    off();
  });
});
