import type { KindRegistry, Layout, LayoutNode, Size } from "../types";
import { validate } from "./validate";
import { MAX_DEPTH, MAX_LINK_TEXT, MAX_NODES } from "./limits";
type Packed = Record<string, unknown>;
const packSize = (size: Size) => ("px" in size ? [0, size.px] : [1, size.weight]);
/** Reshaping only: malformed wire values remain malformed for the single schema in validate. */
function unpackSize(value: unknown): unknown {
  if (!Array.isArray(value) || value.length !== 2) return value;
  return value[0] === 0 ? { px: value[1] } : value[0] === 1 ? { weight: value[1] } : value;
}
/** A pane's optional fields, each with its letter in a link, in the order a link writes them. */
const PANE_FIELDS = [
  ["l", "linkedTo"],
  ["p", "kept"],
  ["h", "pinned"],
  ["f", "follows"],
  ["g", "born"],
  ["e", "role"],
  ["y", "priority"],
] as const;
/** Copy each pane field `from` has, from its letter (`0`) or its name (`1`), to the other. */
function copyFields(from: Packed, to: Packed, at: 0 | 1): void {
  for (const pair of PANE_FIELDS)
    if (from[pair[at]] !== undefined) to[pair[1 - at]!] = from[pair[at]];
}
const TYPE_LETTER = { pane: "p", stack: "s", row: "r", column: "c" } as const;
const LETTER_TYPE: Record<string, string> = { p: "pane", s: "stack", r: "row", c: "column" };

function pack(node: LayoutNode): Packed {
  const n: Packed = { i: node.id, t: TYPE_LETTER[node.type], s: packSize(node.size) };
  if (node.userSized !== undefined) n.u = node.userSized;
  if (node.base !== undefined) n.b = packSize(node.base);
  if (node.type === "pane") {
    n.r = [node.ref.kind, node.ref.params];
    copyFields(node as unknown as Packed, n, 1);
    return n;
  }
  n.n = node.children.map(pack);
  if (node.type !== "stack") {
    if (node.scroll !== undefined) n.x = node.scroll;
    return n;
  }
  n.a = node.active;
  if (node.origin) n.o = node.origin;
  return n;
}
/** A packed tree as the layout `validate` checks. A link past what one holds (limits.ts) stops here, before more of it is
 *  unpacked: `seen` counts the nodes so far. */
function unpack(value: unknown, depth = 0, seen = { nodes: 0 }): unknown {
  if (depth > MAX_DEPTH || ++seen.nodes > MAX_NODES) throw new Error("Past what a link holds");
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const n = value as Packed;
  const out = unpackNode(n);
  if (out.type === "pane") unpackPane(n, out);
  else unpackGroup(n, out, (c) => unpack(c, depth + 1, seen));
  return out;
}
/** What every node has: its id, type and sizes. */
function unpackNode(n: Packed): Packed {
  const out: Packed = { id: n.i, type: LETTER_TYPE[String(n.t)], size: unpackSize(n.s) };
  if (n.u !== undefined) out.userSized = n.u;
  if (n.b !== undefined) out.base = unpackSize(n.b);
  // Old tucked and rail URLs are deliberately unsupported by this spike.
  if (n.k !== undefined || n.c !== undefined || n.d !== undefined) out.legacy = true;
  return out;
}
function unpackPane(n: Packed, out: Packed): void {
  out.ref = Array.isArray(n.r) && n.r.length === 2 ? { kind: n.r[0], params: n.r[1] } : n.r;
  copyFields(n, out, 0);
}
function unpackGroup(n: Packed, out: Packed, child: (c: unknown) => unknown): void {
  out.children = Array.isArray(n.n) ? n.n.map(child) : n.n;
  if (n.x !== undefined) out.scroll = n.x;
  if (out.type === "stack") {
    out.active = n.a;
    if (n.o) out.origin = n.o;
  }
}
export function encode(layout: Layout): string {
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      layout.version,
      pack(layout.root),
      ...(layout.overlay ? [layout.overlay] : []),
    ]),
  );
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `1.${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

export function decode(text: string, kinds: KindRegistry): Layout | null {
  try {
    if (
      typeof text !== "string" ||
      text.length > MAX_LINK_TEXT ||
      !/^1\.[A-Za-z0-9_-]+$/.test(text)
    )
      return null;
    const payload = text.slice(2),
      binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    if (btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") !== payload)
      return null;
    const data = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(binary, (c) => c.charCodeAt(0)),
      ),
    );
    if (!Array.isArray(data) || (data.length !== 2 && data.length !== 3) || data[0] !== 1)
      return null;
    const layout = {
      version: 1,
      root: unpack(data[1]),
      ...(data.length === 3 ? { overlay: data[2] } : {}),
    } as Layout;
    return validate(layout, kinds).ok ? layout : null;
  } catch {
    return null;
  }
}
