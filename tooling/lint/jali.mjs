/**
 * Jali's own lint rules, run by `vp lint` (vite.config.ts, `lint.jsPlugins`).
 *
 * `jali/no-render-store-read`: a React component or hook reads the store only through a subscription (`useUi`,
 * `useModelValue`, `useDerived`, …), never with `store.get()`, `store.model()` or `store.snapshot()` as it renders. A
 * read outside a subscription doesn't re-render when what it read changes (a list's new title stayed old in "Not in
 * the current results"), and React can't keep it consistent with the rest of a concurrent render. Inside a handler, an
 * effect or a callback, reading the store as it is now is right, and allowed. The hooks that make the subscriptions
 * (packages/react/src/state/) are where the rule is off.
 */
import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const READS = new Set(["get", "model", "snapshot"]);
const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
/** Callbacks React runs as the component renders, outside any subscription (`useDerived`'s derive is inside one). */
const RENDER_CALLBACKS = new Set(["useMemo"]);

/** A function's name: its own, or the variable or property it is assigned to. */
function nameOf(fn) {
  if (fn.id?.name) return fn.id.name;
  const p = fn.parent;
  if (p?.type === "VariableDeclarator" && p.id.type === "Identifier") return p.id.name;
  return undefined;
}
/** A component (`Shelf`) or a hook (`useShelf`): its body runs as it renders. */
const renders = (name) => !!name && (/^[A-Z]/.test(name) || /^use[A-Z]/.test(name));
const calleeName = (call) =>
  call.callee.type === "Identifier"
    ? call.callee.name
    : call.callee.type === "MemberExpression" && call.callee.property.type === "Identifier"
      ? call.callee.property.name
      : undefined;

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
        const callee = node.callee;
        if (
          callee.type !== "MemberExpression" ||
          callee.property.type !== "Identifier" ||
          !READS.has(callee.property.name) ||
          callee.object.type !== "Identifier" ||
          !/^store$/i.test(callee.object.name)
        )
          return;
        let fn = node.parent;
        while (fn && !FUNCTIONS.has(fn.type)) fn = fn.parent;
        if (!fn) return;
        const call = fn.parent;
        const inRenderCallback =
          call?.type === "CallExpression" &&
          call.arguments[0] === fn &&
          RENDER_CALLBACKS.has(calleeName(call));
        if (renders(nameOf(fn)) || inRenderCallback)
          context.report({
            node,
            message: `store.${callee.property.name}() as it renders: read it through a subscription (useUi, useModelValue, useDerived), or in a handler or effect`,
          });
      },
    };
  },
});

export default definePlugin({
  meta: { name: "jali" },
  rules: { "no-render-store-read": noRenderStoreRead },
});
