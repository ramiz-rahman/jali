import { layout, toLayout } from "@jali/core/adapter";
import type { Layout, LayoutNode, LayoutInput } from "@jali/core";

function checkRow(node: layout.DeepReadonly<LayoutNode>) {
  if (node.type === "row" && node.scroll)
    throw new Error("LiteRoot does not support scrolling rows");
}

function checkOverlay(tree: Layout) {
  if (tree.overlay?.hidden?.length || tree.overlay?.tucks.length)
    throw new Error("LiteRoot needs a fixed layout without hidden or tucked panes");
}

function fixedTree(input: LayoutInput) {
  const tree = structuredClone(toLayout(input));
  const ids = new Set<string>();
  for (const node of layout.tree.nodes(tree.root)) {
    if (!node.id || ids.has(node.id)) throw new Error("LiteRoot needs a unique id for every node");
    ids.add(node.id);
    checkRow(node);
  }
  return tree;
}

function stored(key: string) {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    /* Missing or inaccessible storage uses the starting layout. */
  }
  return undefined;
}

function read(key: string, tree: Layout) {
  const saved = stored(key);
  if (saved?.version === 1 && saved.shape === layout.tree.shape(tree.root)) return saved;
}

function isWeight(weight: unknown): weight is number {
  return typeof weight === "number" && weight > 0 && weight <= 1e7;
}

type Preference = { weight?: number; userSized?: boolean; active?: string };
function apply(node: LayoutNode, pref: Preference) {
  const { weight, active } = pref;
  if (isWeight(weight)) {
    node.base = node.size;
    node.size = { weight };
    node.userSized = pref.userSized === true;
  }
  if (node.type === "stack" && node.children.some((p) => p.id === active)) node.active = active!;
}

// Preferences can change sizes and tab choices, never the app's tree, pane refs or content.
export function restore(input: LayoutInput, key?: string) {
  const tree = fixedTree(input);
  checkOverlay(tree);
  const saved = key ? read(key, tree) : undefined;
  if (!saved) return { tree };
  function visit(node: LayoutNode) {
    const pref = saved.nodes?.[node.id];
    if (pref) apply(node, pref);
    if (node.type !== "pane") node.children.forEach(visit);
  }
  visit(tree.root);
  const selected = layout.tree.panes(tree.root).some((p) => p.id === saved.selected)
    ? String(saved.selected)
    : undefined;
  return { tree, selected };
}

export function save(key: string | undefined, tree: Layout, selected?: string) {
  if (!key) return;
  const nodes = Object.fromEntries(
    layout.tree.nodes(tree.root).map((n) => [
      n.id,
      {
        ...(n.base && "weight" in n.size ? { weight: n.size.weight, userSized: n.userSized } : {}),
        ...(n.type === "stack" ? { active: n.active } : {}),
      },
    ]),
  );
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ version: 1, shape: layout.tree.shape(tree.root), nodes, selected }),
    );
  } catch {
    /* Storage can be disabled. */
  }
}
