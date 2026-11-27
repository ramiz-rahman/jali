import { describe, expect, it } from "vite-plus/test";
import { createResultStore } from "./result-store";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i }));

describe("the visit's query results", () => {
  it("are kept while they fit the budget, the oldest let go first, never the newest", () => {
    const dropped: string[] = [];
    const store = createResultStore({ budget: 100, dropped: (id) => dropped.push(id) });
    store.set("a", { rows: rows(40) });
    store.set("b", { rows: rows(40) });
    store.set("c", { rows: rows(40) });
    expect(dropped).toEqual(["a"]);
    expect(store.get("a")).toBeUndefined();
    expect(store.wasLetGo("a")).toBe(true);
    expect(store.get("c")?.rows).toHaveLength(40);
    // One larger than the whole budget is kept, alone.
    store.set("d", { rows: rows(500) });
    expect(dropped).toEqual(["a", "b", "c"]);
    expect(store.get("d")?.rows).toHaveLength(500);
    expect(store.wasLetGo("unknown")).toBe(false);
  });
});
