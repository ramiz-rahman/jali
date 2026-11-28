/** A key column's value as a link to its record (refs.ts), on the catalog the data layer reads. */
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { createDataLayer } from "../../data";
import { testDataset } from "../../data/testing";
import type { TableInfo } from "../../data/types";
import { foreignKeyRef, recordRef } from "./refs";

describe("a key column's link", () => {
  const { api } = createDataLayer(testDataset);
  let items: TableInfo;
  let orders: TableInfo;
  beforeAll(async () => {
    const catalog = await api.catalog();
    items = catalog.find((t) => t.name === "order_items")!;
    orders = catalog.find((t) => t.name === "orders")!;
  }, 30000);
  const column = (t: TableInfo, name: string) => t.columns.find((c) => c.name === name)!;

  it("links a key to its record's primary key", () => {
    expect(foreignKeyRef(column(orders, "customer_id"), 5)).toEqual(recordRef("customers", 5));
    expect(foreignKeyRef(column(items, "order_id"), 7)).toEqual(recordRef("orders", 7));
  });

  it("doesn't link a column that is only part of a composite key: its value isn't a record's id", () => {
    // order_items (order_id, customer_id) references orders (id, customer_id): customer_id alone names no order.
    expect(column(items, "customer_id").references).toEqual({
      table: "orders",
      column: "customer_id",
    });
    expect(foreignKeyRef(column(items, "customer_id"), 5)).toBeNull();
  });

  it("has no link for a null or empty value, or a plain column", () => {
    expect(foreignKeyRef(column(orders, "customer_id"), null)).toBeNull();
    expect(foreignKeyRef(column(orders, "customer_id"), "")).toBeNull();
    expect(foreignKeyRef(column(orders, "status"), "shipped")).toBeNull();
  });
});
