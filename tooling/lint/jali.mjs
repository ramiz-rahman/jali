/**
 * Jali's own lint rules, run by `vp lint` (vite.config.ts, `lint.jsPlugins`).
 *
 * `jali/no-render-store-read`: a React component or hook reads the store only through a subscription (`useUi`,
 * `useModelValue`, `useDerived`, …), never with `store.get()`, `store.model()` or `store.snapshot()` as it renders. A
 * read outside a subscription doesn't re-render when what it read changes (a list's new title stayed old in "Not in
 * the current results"), and React can't keep it consistent with the rest of a concurrent render. Inside a handler, an
 * effect or a callback, reading the store as it is now is right, and allowed. A value read once on purpose is
 * `useFrozen`'s. The hooks that make the subscriptions (packages/react/src/state/) are where the rule is off.
 */
import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const READS = new Set(["get", "model", "snapshot"]);
const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);

/** `x.y(…)`'s member expression; undefined for a plain call. */
const memberOf = (call) => (call.callee.type === "MemberExpression" ? call.callee : undefined);
const isStore = (o) => o?.type === "Identifier" && /^store$/i.test(o.name);

/** `store.get()`, `store.model()` or `store.snapshot()`: the read's name; else undefined. */
function storeRead(call) {
  const m = memberOf(call);
  return m && isStore(m.object) && READS.has(m.property.name) ? m.property.name : undefined;
}

/** The function a node is in, if any. */
function enclosing(node) {
  let fn = node.parent;
  while (fn && !FUNCTIONS.has(fn.type)) fn = fn.parent;
  return fn;
}

/** A function's name: its own, or the variable it is assigned to. */
const assignedTo = (fn) =>
  fn.parent?.type === "VariableDeclarator" ? fn.parent.id.name : undefined;
const nameOf = (fn) => fn.id?.name ?? assignedTo(fn);

/** A component (`Shelf`) or a hook (`useShelf`): its body runs as it renders. */
const renders = (name) => /^[A-Z]|^use[A-Z]/.test(name ?? "");

/** The call `fn` is the first argument of, if it is one. */
const callOf = (fn) =>
  fn.parent?.type === "CallExpression" && fn.parent.arguments[0] === fn ? fn.parent : undefined;
const calleeName = (callee) => callee.name ?? callee.property?.name ?? "";

/** `useMemo`'s callback: it runs as the component renders, outside any subscription (`useDerived`'s is inside one). */
function inUseMemo(fn) {
  const call = callOf(fn);
  return !!call && calleeName(call.callee) === "useMemo";
}

/** Whether `fn` runs as a component renders: a component's or hook's body, or a `useMemo` callback. */
const atRender = (fn) => renders(nameOf(fn)) || inUseMemo(fn);

const noRenderStoreRead = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Read the store through a subscription while rendering, not store.get()/model()/snapshot()",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        const read = storeRead(node);
        if (!read) return;
        const fn = enclosing(node);
        if (fn && atRender(fn))
          context.report({
            node,
            message: `store.${read}() as it renders: read it through a subscription (useUi, useModelValue, useDerived), or in a handler or effect`,
          });
      },
    };
  },
});

export default definePlugin({
  meta: { name: "jali" },
  rules: { "no-render-store-read": noRenderStoreRead },
});
