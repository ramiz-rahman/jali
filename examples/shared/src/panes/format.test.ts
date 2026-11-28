import { createTestJali } from "jali-layout/testing";
import { nextSort, orderByString, parseFilter } from "./grid/grid-state";
import { recordKind } from "./kinds/record";
import { describe, expect, it } from "vite-plus/test";
import type { ColumnInfo } from "../data/types";
import {
  cellKind,
  columnLabel,
  formatCell,
  formatJson,
  formatMoney,
  formatTimestamp,
  rawText,
  formatCompact,
  formatCount,
  formatMs,
  isNumericType,
} from "./format";
import { foreignKeyRef, recordRef, relatedRef, rowId } from "./shared/refs";

const col = (name: string, type = "text", extra: Partial<ColumnInfo> = {}): ColumnInfo => ({
  name,
  type,
  nullable: false,
  primaryKey: false,
  ...extra,
});

describe("formatting", () => {
  it("formats numbers and money", () => {
    expect(formatCell(12500, col("total_cents", "integer", { format: "money" }))).toBe("125.00");
    expect(formatCell(1234, col("quantity", "integer"))).toBe("1,234");
    expect(formatCell(null)).toBe("");
    expect(formatCount(12345)).toBe("12,345");
    expect(formatMs(12.4)).toBe("12 ms");
    expect(formatMs(1500)).toBe("1.50 s");
    expect(formatCompact(1500)).toBe("1.5k");
    expect(isNumericType("INTEGER")).toBe(true);
    expect(isNumericType("text")).toBe(false);
    // A query result's column is typed from its values: "number" lines up as a number does.
    expect(isNumericType("number")).toBe(true);
  });
  it("cycles sort", () => {
    const a = nextSort(null, "name");
    const b = nextSort(a, "name");
    expect(a).toEqual({ column: "name", dir: "asc" });
    expect(b).toEqual({ column: "name", dir: "desc" });
    expect(nextSort(b, "name")).toBeNull();
    expect(orderByString(b)).toBe("name DESC");
  });
  it("parses filters by column type", () => {
    expect(parseFilter(col("id", "integer"), " 7 ")).toBe(7);
    expect(parseFilter(col("id", "integer"), "x")).toBeNull();
    expect(parseFilter(col("name"), "Amina")).toBe("Amina");
    expect(parseFilter(col("name"), "  ")).toBeNull();
  });
});

describe("relation links", () => {
  it("joins composite keys in the key's order, which needn't be the columns'", () => {
    const columns = [
      col("line_number", "integer", { primaryKey: true }),
      col("order_id", "integer", { primaryKey: true }),
      col("quantity", "integer"),
    ];
    const info = { name: "order_items", rowCount: 1, columns, referencedBy: [] };
    const row = { order_id: 789, line_number: 2, quantity: 1 };
    expect(rowId({ ...info, primaryKey: ["order_id", "line_number"] }, row)).toBe("789:2");
    // No primary key: the first column names the row.
    expect(rowId({ ...info, primaryKey: [] }, row)).toBe("2");
  });
  it("links foreign keys to records, never nulls", () => {
    const fk = col("customer_id", "integer", {
      references: { table: "customers", column: "id" },
      linksTo: "customers",
    });
    // A whole-number id is a number however it was read, so a grid's row and a link name the same object.
    expect(foreignKeyRef(fk, 69)).toEqual({
      kind: "record",
      params: { table: "customers", id: 69 },
    });
    expect(foreignKeyRef(fk, "69")).toEqual(foreignKeyRef(fk, 69));
    expect(foreignKeyRef(fk, null)).toBeNull();
    expect(foreignKeyRef(col("status"), "paid")).toBeNull();
  });
  it("keeps an id that isn't a whole number as text", () => {
    expect(recordRef("order_items", "789:2").params.id).toBe("789:2");
    expect(recordRef("codes", "007").params.id).toBe("007");
  });
  it("turns a related list into a related ref", () => {
    expect(
      relatedRef({
        label: "Orders by Amina Okafor",
        table: "orders",
        count: 1,
        where: { customer_id: 69 },
      }),
    ).toEqual({
      kind: "related",
      params: {
        table: "orders",
        column: "customer_id",
        value: 69,
        label: "Orders by Amina Okafor",
      },
    });
  });
  it("keeps a composite key's columns whole, in one order", () => {
    expect(
      relatedRef({
        label: "Order items by this order",
        table: "order_items",
        count: 2,
        where: { order_id: 21, customer_id: 1 },
      }).params,
    ).toEqual({
      table: "order_items",
      where: '{"customer_id":1,"order_id":21}',
      label: "Order items by this order",
    });
  });
  it("titles refs", () => {
    const { jali } = createTestJali({
      panes: [recordKind],
      layout: recordKind({ table: "customers", id: "69" }),
    });
    expect(jali.model().panes[0]!.title).toBe("customer 69");
  });
});

describe("cell formatters", () => {
  it("formats ISO timestamps as en-GB, 24-hour", () => {
    expect(formatTimestamp("2026-01-01T10:30:00Z")).toBe("1 Jan 2026, 10:30");
    expect(formatTimestamp("2026-11-01T00:00:00Z")).toBe("1 Nov 2026, 00:00");
    expect(formatTimestamp("2026-09-05T23:05:59.123Z")).toBe("5 Sep 2026, 23:05");
    expect(formatTimestamp("2026-01-01T10:30:00+02:00")).toBe("1 Jan 2026, 08:30");
    expect(formatTimestamp("2026-03-04 07:08")).toBe("4 Mar 2026, 07:08");
  });
  it("formats plain dates without a time", () => {
    expect(formatTimestamp("2026-01-01")).toBe("1 Jan 2026");
  });
  it("leaves non-dates alone", () => {
    expect(formatTimestamp("hello")).toBeNull();
    expect(formatTimestamp("2026-13-45")).toBeNull();
    expect(formatTimestamp(12)).toBeNull();
    expect(formatCell("2026-01-01T10:30:00Z", { name: "ordered_at" })).toBe("1 Jan 2026, 10:30");
    expect(formatCell("paid", { name: "status" })).toBe("paid");
  });
  it("formats money from cents", () => {
    expect(formatMoney(12500)).toBe("125.00");
    expect(formatMoney(5)).toBe("0.05");
    expect(formatMoney(123456789)).toBe("1,234,567.89");
  });
  it("titles money columns without _cents", () => {
    expect(columnLabel("total_cents", "money")).toBe("Total");
    expect(columnLabel("price_cents", "money")).toBe("Price");
    expect(columnLabel("unit_price_cents", "money")).toBe("Unit price");
    expect(columnLabel("amount_cents", "money")).toBe("Amount");
    expect(columnLabel("quantity")).toBe("quantity");
  });
  it("compacts JSON columns", () => {
    expect(formatJson('{ "a": 1,\n "b": [1, 2] }')).toBe('{"a":1,"b":[1,2]}');
    expect(formatJson('{"a":1}', true)).toBe('{\n  "a": 1\n}');
    expect(formatJson("not json")).toBe("not json");
    expect(formatCell('{ "source": "trigger" }', { name: "payload_json", format: "json" })).toBe(
      '{"source":"trigger"}',
    );
  });
  it("classifies cells and keeps raw values", () => {
    expect(cellKind(null)).toBe("null");
    expect(cellKind(5, { name: "price_cents", format: "money" })).toBe("money");
    expect(cellKind(5, { name: "quantity" })).toBe("number");
    expect(cellKind("2026-01-01", { name: "x" })).toBe("time");
    expect(cellKind("{}", { name: "metadata_json", format: "json" })).toBe("json");
    expect(rawText(12500)).toBe("12500");
    expect(rawText("2026-01-01T10:30:00Z")).toBe("2026-01-01T10:30:00Z");
    expect(rawText(null)).toBe("NULL");
  });
});
