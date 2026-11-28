/**
 * The sizes a person dragged, kept on their device rather than in a link ("local", the default): taken out of a
 * layout as it is written, and put back as it is read, keyed by the layout's structure.
 */
import type { Layout, LayoutNode, NodeId, ObjectRef } from "../layout/types";
import { own as ownOf } from "../own";

/**
 * What a layout link carries about sizes. "link": everything, so the link reopens exactly as it was.
 * "local": the layout as designed; sizes the person dragged stay on their device, keyed by the layout's structure,
 * so their own reloads keep them and a colleague opens the link at the designed proportions.
 */
export type LinkSizes = "link" | "local";

/** A node's sizes, as the person left them. */
export type PersonalSizes = Record<NodeId, Pick<LayoutNode, "size" | "base" | "userSized">>;

/** The layout with every divider the person moved put back (each node's `base`, else an equal share), and those sizes. */
/** A copy of the tree under `n`, each node's copy made by `copy`. */
function copyTree(n: LayoutNode, copy: (n: LayoutNode) => LayoutNode): LayoutNode {
  const out = copy(n);
  if (out.type !== "pane")
    (out as { children: LayoutNode[] }).children = out.children.map((c) => copyTree(c, copy));
  return out;
}

export function splitPersonalSizes(layout: Layout): { layout: Layout; sizes: PersonalSizes } {
  const sizes: PersonalSizes = Object.create(null);
  const strip = (n: LayoutNode): LayoutNode => {
    const out = { ...n };
    if (n.base !== undefined || n.userSized) {
      sizes[n.id] = {
        size: n.size,
        ...(n.base ? { base: n.base } : {}),
        ...(n.userSized ? { userSized: true } : {}),
      };
      out.size = n.base ?? { weight: 1 };
      delete out.base;
      delete out.userSized;
    }
    return out;
  };
  return { layout: { ...layout, root: copyTree(layout.root, strip) }, sizes };
}

/** One positive px or weight, as a node's size holds it. */
const isSize = (v: unknown): v is LayoutNode["size"] => {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).length !== 1) return false;
  const n = (v as { px?: unknown; weight?: unknown }).px ?? (v as { weight?: unknown }).weight;
  return typeof n === "number" && Number.isFinite(n) && n > 0;
};

/** The part of a stored entry that is a node's sizes: `size` and `base` that are sizes, and `userSized: true`.
 *  Anything else in it (a `ref`, `children`, another type) is left out; undefined when nothing is left. */
function sizesOf(entry: unknown): PersonalSizes[NodeId] | undefined {
  if (!entry || typeof entry !== "object") return undefined;
  const e = entry as Record<string, unknown>;
  const out: PersonalSizes[NodeId] = {} as PersonalSizes[NodeId];
  if (isSize(e.size)) out.size = { ...e.size };
  if (isSize(e.base)) out.base = { ...e.base };
  if (e.userSized === true) out.userSized = true;
  return Object.keys(out).length ? out : undefined;
}

/** `layout` with the person's sizes put back on the nodes that still exist. Only sizes are taken from `sizes`, and
 *  only values a size can hold; anything else stored there is left out. */
export function joinPersonalSizes(layout: Layout, sizes: PersonalSizes): Layout {
  const put = (n: LayoutNode) => ({ ...n, ...sizesOf(ownOf(sizes, n.id)) });
  return { ...layout, root: copyTree(layout.root, put) };
}

/** The layout's shape (ids, types and what each pane shows), so sizes kept for one layout never land on another. */
export function structureKey(layout: Layout): string {
  // Params in key order, so a layout read back from storage that reorders keys (Postgres `jsonb`) keeps its sizes.
  const params = (p: ObjectRef["params"]) =>
    Object.keys(p)
      .sort()
      .map((k) => [k, p[k]]);
  const sig = (n: LayoutNode): unknown =>
    n.type === "pane"
      ? [n.id, n.ref.kind, params(n.ref.params)]
      : [n.id, n.type, n.children.map(sig)];
  const text = JSON.stringify(sig(layout.root));
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
