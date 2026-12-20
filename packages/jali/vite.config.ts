import { minify } from "terser";
import { defineConfig, parseSync, Visitor } from "vite-plus";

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
  "compact",
  "page",
  "testing",
  "adapter",
  "vanilla",
  "url",
  "persist",
  "palette",
  "settings",
  "chooser",
  "rename",
  "pop-out",
  "pressed",
  "docks",
  "floats",
  "features",
];
const FRAMEWORK_FREE = new Set([
  "index",
  "testing",
  "adapter",
  "vanilla",
  "url",
  "persist",
  "layout",
]);
const isDts = (id: string) => /\.d\.[cm]?ts(\?|$)/.test(id);
const fromCore = (id: string) => !isDts(id) && /[\\/]packages[\\/]core[\\/]src[\\/]/.test(id);
const fromReact = (id: string) => !isDts(id) && /[\\/]packages[\\/]react[\\/]src[\\/]/.test(id);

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

// Keep browser types local to this module. In a browser the constructor
// prototypes give the exact platform types. A server never creates these hosts.
const browserTypes = [
  "HTMLElement",
  "Element",
  "Document",
  "Node",
  "Event",
  "EventTarget",
  "KeyboardEvent",
  "AbortSignal",
  "ParentNode",
  "ShadowRoot",
];
const platformType = (name: string) =>
  name === "ParentNode"
    ? "typeof globalThis extends { Node: { prototype: {parentNode: infer T} } } ? NonNullable<T> : object"
    : `typeof globalThis extends { ${name}: { prototype: infer T } } ? T : object`;

const TYPE_DECLS = new Set(["TSTypeAliasDeclaration", "TSInterfaceDeclaration"]);
const declaredType = (stmt: ReturnType<typeof parseSync>["program"]["body"][number]) => {
  const decl = stmt.type === "ExportNamedDeclaration" ? stmt.declaration : stmt;
  return decl && TYPE_DECLS.has(decl.type) ? (decl as { id: { name: string } }).id.name : "";
};
const localTypeNames = (body: ReturnType<typeof parseSync>["program"]["body"]) =>
  new Set(body.map(declaredType).filter(Boolean));

const platformTypes = {
  name: "jali:platform-types",
  renderChunk(code: string, chunk: { fileName: string }) {
    if (!chunk.fileName.endsWith(".d.ts") || !browserTypes.some((t) => code.includes(t))) return;
    const program = parseSync("chunk.d.ts", code).program;
    const local = localTypeNames(program.body);
    const parts: string[] = [];
    let at = 0;
    new Visitor({
      TSTypeReference({ typeName: n }) {
        if (n.type !== "Identifier" || !browserTypes.includes(n.name) || local.has(n.name)) return;
        parts.push(code.slice(at, n.start), "(" + platformType(n.name) + ")");
        at = n.end;
      },
    }).visit(program);
    return parts.length ? { code: parts.join("") + code.slice(at), map: null } : undefined;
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
      compress: { passes: 3, directives: false },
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
      // Rolldown includes its own banner in the source map offsets.
      banner: (chunk) => {
        if (chunk.fileName.endsWith(".d.ts")) return "";
        const client = chunk.isEntry
          ? !FRAMEWORK_FREE.has(chunk.name)
          : chunk.moduleIds.some(fromReact);
        return client ? '"use client";' : "";
      },
      codeSplitting: {
        groups: [
          // A group takes what its modules import too, so core's, which React imports, is matched first.
          // Keep declaration modules out of the JS groups so rolldown-plugin-dts emits its own .d.ts chunks.
          { name: "core", priority: 2, test: fromCore },
          { name: "react", priority: 1, test: fromReact },
        ],
      },
    },
    deps: {
      alwaysBundle: [/^@jali\//],
      neverBundle: [/^react/],
      dts: { alwaysBundle: [/^@jali\//] },
    },
    plugins: [layoutNamespace, compress, platformTypes],
    onSuccess: "node scripts/build-css.mjs",
  },
});

function withoutJsxMarkers(code: string) {
  let offset = 0;
  const parts: string[] = [];
  for (const { start, end, value } of parseSync("chunk.js", code).comments.filter(
    (c) => c.type === "Block",
  )) {
    if (!/^[@#]__PURE__$/.test(value.trim()) || !/^\s*jsxs?\(/.test(code.slice(end, end + 24)))
      continue;
    parts.push(code.slice(offset, start), " ".repeat(end - start));
    offset = end;
  }
  return parts.join("") + code.slice(offset);
}
