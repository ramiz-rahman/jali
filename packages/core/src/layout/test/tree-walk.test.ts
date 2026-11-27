/**
 * `find` and `parent` walk the tree and stop at the match (#32): they listed every node first (`nodes`, a new array
 * per lookup), which the layout operations do in loops. The answers are the ones `nodes` order gives.
 */
import { describe, expect, it } from "vite-plus/test";
import { find, nodes, parent } from "../tree/tree";
import type { LayoutNode } from "../types";

const pane = (id: string) => ({ id, type: "pane" }) as unknown as LayoutNode;
const split = (id: string, ...children: LayoutNode[]) =>
  ({ id, type: "row", children }) as unknown as LayoutNode;
/** A node that fails when anything reads it: a walk that stopped at its match never gets there. */
const untouchable = new Proxy({} as LayoutNode, {
  get() {
    throw new Error("read past the match");
  },
});

describe("find and parent", () => {
  it("stop at the first match", () => {
    const root = split("root", split("left", pane("a"), pane("b")), split("right", untouchable));
    expect(find(root, "b")?.id).toBe("b");
    expect(parent(root, "b")?.id).toBe("left");
    expect(find(root, "root")).toBe(root);
  });

  it("answer as the order of `nodes` does, a repeated id included", () => {
    const root = split("root", split("x", pane("a")), split("y", pane("a"), pane("x")), pane("b"));
    for (const id of ["root", "x", "y", "a", "b", "missing"]) {
      expect(find(root, id)).toBe(nodes(root).find((n) => n.id === id));
      expect(parent(root, id)).toBe(
        nodes(root).find((n) => n.type !== "pane" && n.children.some((c) => c.id === id)),
      );
    }
  });
});
