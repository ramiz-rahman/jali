/** Which rows a related pane is (related.tsx): the same rows, however a link names them, are one pane. */
import { describe, expect, it } from "vite-plus/test";
import { relatedRef } from "../../data/refs";
import { relatedIdentity } from "./related";

describe("a related list's identity", () => {
  it("is its table, column and value for a one-column key, as a link writes them", () => {
    expect(
      relatedIdentity({ table: "launches", column: "rocket_id", value: "R-7", label: "Launches" }),
    ).toEqual(["launches", "rocket_id", "R-7"]);
  });

  it("is a composite key's every column, whatever order its where was written in", () => {
    const a = relatedRef({ label: "A", table: "t", count: 1, where: { x: 1, y: "b" } });
    const b = relatedRef({ label: "B", table: "t", count: 1, where: { y: "b", x: 1 } });
    expect(relatedIdentity(a.params)).toEqual(["t", "x", "1", "y", "b"]);
    expect(relatedIdentity(b.params)).toEqual(relatedIdentity(a.params));
  });

  it("reads a where that isn't columns and values as none", () => {
    expect(relatedIdentity({ table: "t", column: "c", value: 2, where: "[1]" })).toEqual([
      "t",
      "c",
      "2",
    ]);
    expect(relatedIdentity({ table: "t", column: "c", value: 2, where: "{" })).toEqual([
      "t",
      "c",
      "2",
    ]);
  });
});
