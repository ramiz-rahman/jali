import { minify } from "terser";
import { defineConfig, parseSync } from "vite-plus";

// `vp pack` builds the published package, `jali-layout`, from the workspace packages @jali/core and @jali/react (private):
// ESM, declarations and source maps, one entry per subpath. The code comes from their source (the "source"
// condition); the declarations from their dist/, so build them first (`pnpm build:packages` does, in order).
//
// - Two chunks hold the code: `core` (everything from packages/core) and `react` (everything from packages/react).
//   An app's bundler tree-shakes each, as it did @jali/core's and @jali/react's dist, and the size gate measures
//   each as before (tooling/size.mjs).
// - "use client" starts the `react` chunk and every entry that re-exports it, so a React Server Components host
//   (Next.js's App Router) loads them on the client. The framework-free entries (`jali-layout`, `jali-layout/url`,
//   `jali-layout/testing`, `jali-layout/adapter`) and the `core` chunk don't have it.
// - `layout` is a namespace (`export * as layout`). Bundled, it becomes an object of getters an app can't tree-shake,
//   so it is built as a file of its own and re-exported from it (`export * as layout from "./layout.js"`), which
//   bundlers tree-shake member by member. `dist/layout.js` is not an entry of the package.
// - React stays an import (an optional peer); nothing else is imported.
const ENTRIES = [
  "index",
  "react",
  "lite",
  "page",
  "testing",
  "adapter",
  "url",
  "persist",
  "palette",
  "settings",
  "chooser",
  "rename",
  "pop-out",
  "pressed",
  "docks",
  "features",
];
const FRAMEWORK_FREE = new Set(["index", "testing", "adapter", "url", "persist", "layout"]);
const fromReact = (id: string) => /[\\/]packages[\\/]react[\\/]src[\\/]/.test(id);

const layoutNamespace = {
  name: "jali:layout-namespace",
  resolveId(id: string, importer?: string) {
    if (
      id === "./layout" &&
      importer &&
      /[\\/]core[\\/]src[\\/](index|adapter)\.(d\.)?ts$/.test(importer)
    )
      return { id: "./layout.js", external: true };
  },
};

const useClient = {
  name: "jali:use-client",
  renderChunk(
    code: string,
    chunk: { name: string; fileName: string; isEntry: boolean; moduleIds: string[] },
  ) {
    if (chunk.fileName.endsWith(".d.ts")) return;
    const client = chunk.isEntry
      ? !FRAMEWORK_FREE.has(chunk.name)
      : chunk.moduleIds.some(fromReact);
    if (client) return { code: `"use client";\n${code}`, map: null };
  },
};

/**
 * Every declaration file names the DOM library it needs (`Window`, `KeyboardEvent`, `HTMLElement` in the ports and the
 * adapter's types), so an app that compiles without `lib: ["DOM"]` (a Node program on the framework-free entries)
 * typechecks as it runs. pack-check typechecks one.
 */
const domLib = {
  name: "jali:dom-lib",
  renderChunk(code: string, chunk: { fileName: string }) {
    if (chunk.fileName.endsWith(".d.ts"))
      return { code: `/// <reference lib="dom" />\n${code}`, map: null };
  },
};

// Compress before the app bundles Jali. Preserve ES module exports, source maps and the
// pure annotations a consumer needs to drop unused features.
const compress = {
  name: "jali:compress",
  async renderChunk(code: string, chunk: { name: string; fileName: string }) {
    if (!chunk.fileName.endsWith(".js") || !["core", "react"].includes(chunk.name)) return;
    // JSX calls live inside components. Terser can move their pure marker to a
    // return statement, which bundlers reject. Blank just that generated marker
    // at equal width for source maps. Keep module-level memo and factory markers.
    if (chunk.name === "react") code = withoutJsxMarkers(code);
    const result = await minify(code, {
      module: true,
      ecma: 2022,
      mangle: false,
      compress: { passes: 3 },
      format: { preserve_annotations: true, beautify: true },
      sourceMap: { asObject: true },
    });
    return { code: result.code!, map: result.map! };
  },
};

export default defineConfig({
  pack: {
    entry: {
      ...Object.fromEntries(ENTRIES.map((e) => [e, `src/${e}.ts`])),
      layout: "../core/src/layout/index.ts",
    },
    format: "esm",
    dts: true,
    // The packages' own source: an example that can't emit declarations never breaks the build.
    tsconfig: "../../tsconfig.build.json",
    platform: "neutral",
    target: "es2022",
    sourcemap: true,
    clean: true,
    inputOptions: { resolve: { conditionNames: ["source", "import", "default"] } },
    outputOptions: {
      codeSplitting: {
        groups: [
          // A group takes what its modules import too, so core's, which React imports, is matched first.
          { name: "core", priority: 2, test: /[\\/]packages[\\/]core[\\/]src[\\/]/ },
          { name: "react", priority: 1, test: fromReact },
        ],
      },
    },
    deps: {
      alwaysBundle: [/^@jali\//],
      neverBundle: [/^react/],
      dts: { alwaysBundle: [/^@jali\//] },
    },
    plugins: [layoutNamespace, compress, useClient, domLib],
    onSuccess: "node scripts/build-css.mjs",
  },
});

function withoutJsxMarkers(code: string) {
  let offset = 0;
  const parts: string[] = [];
  for (const { start, end, value, type } of parseSync("chunk.js", code).comments) {
    if (
      type !== "Block" ||
      !/^[@#]__PURE__$/.test(value.trim()) ||
      !/^\s*jsxs?\(/.test(code.slice(end, end + 24))
    )
      continue;
    parts.push(code.slice(offset, start), " ".repeat(end - start));
    offset = end;
  }
  return parts.join("") + code.slice(offset);
}
