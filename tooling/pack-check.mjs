#!/usr/bin/env node
/**
 * The package as an app installs it, not as the workspace links it. Packs `jali-layout` (packages/jali) with `pnpm pack`
 * (which builds it, and writes the published package.json: publishConfig's exports, no workspace: ranges), unpacks it
 * into a throwaway app's node_modules beside React, and then:
 *
 *   - checks @jali/core and @jali/react are private (workspace packages, never published);
 *   - checks the package.json: no workspace: range, no "source" condition, React an optional peer, and every export
 *     points at a file in the tarball;
 *   - checks "use client" starts every React file (React Server Components hosts) and no framework-free one;
 *   - checks every type a public signature names is exported from an app's entry (tooling/public-types.mjs);
 *   - typechecks a consumer against the packed .d.ts: examples/minimal, `Register` declared on "jali-layout", and a test on
 *     jali-layout/testing;
 *   - typechecks a Node program on the framework-free entries without the DOM library (lib: ES2023, no @types);
 *   - builds examples/minimal against the tarball with Vite (no "source" condition, so no workspace source);
 *   - renders a workspace on the server with the packed package and hydrates it in jsdom, with no recoverable error.
 *
 *   pnpm pack-check
 *
 * Leaves nothing behind (node_modules/.pack-check/<pid> is removed). React is the repo's own (19); the React 18 gate
 * (tooling/test-react18.sh) covers 18 against the source.
 */
import { SourceMap } from "node:module";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { check as publicTypes } from "./public-types.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const work = join(root, "node_modules", ".pack-check", String(process.pid));
const app = join(work, "app");
const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.error(`pack-check: ${msg}`);
};
// On Windows, pnpm and node_modules/.bin's launchers are .cmd files, which Node runs only through a shell. Only they
// go through one, quoted, since a shell splits a path at a space (C:\Program Files); node and tar run without one.
const shim = (cmd) =>
  process.platform === "win32" && (cmd === "pnpm" || /node_modules[\\/]\.bin[\\/]/.test(cmd));
const run = (cmd, args, cwd, env = process.env) =>
  execFileSync(shim(cmd) && cmd.includes(" ") ? `"${cmd}"` : cmd, args, {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    shell: shim(cmd),
  });

rmSync(work, { recursive: true, force: true });
mkdirSync(join(app, "node_modules"), { recursive: true });

try {
  // ---------- the workspace packages stay private ----------
  for (const name of ["core", "react"]) {
    const pkg = JSON.parse(readFileSync(join(root, "packages", name, "package.json"), "utf8"));
    if (pkg.private !== true)
      fail(`@jali/${name} must stay private: \`jali\` is the published package`);
  }

  // ---------- pack and unpack ----------
  run("pnpm", ["pack", "--pack-destination", work], join(root, "packages", "jali"));
  // The tarball is named for the package (jali-layout-0.1.0.tgz): read the name, so a rename never leaves this behind.
  const { name } = JSON.parse(readFileSync(join(root, "packages", "jali", "package.json"), "utf8"));
  const tgz = readdirSync(work).find((f) => f.startsWith(`${name}-`) && /-\d[^/]*\.tgz$/.test(f));
  if (!tgz) throw new Error(`pnpm pack made no tarball for ${name}`);
  const pkgDir = join(app, "node_modules", "jali-layout");
  mkdirSync(pkgDir, { recursive: true });
  run("tar", ["-xzf", join(work, tgz), "-C", pkgDir, "--strip-components", "1"], work);
  console.log(
    `pack-check: ${name} ${(statSync(join(work, tgz)).size / 1024).toFixed(1)} KB packed`,
  );

  // ---------- the published package.json ----------
  const text = readFileSync(join(pkgDir, "package.json"), "utf8");
  if (text.includes("workspace:")) fail("jali's package.json keeps a workspace: range");
  const pkg = JSON.parse(text);
  const targets = [];
  const walk = (v) =>
    typeof v === "string" ? targets.push(v) : v && Object.values(v).forEach(walk);
  walk(pkg.exports);
  for (const t of targets)
    if (!existsSync(join(pkgDir, t))) fail(`jali exports ${t}, which the tarball lacks`);
  if (JSON.stringify(pkg.exports).includes('"source"'))
    fail(`jali's published exports keep the "source" condition`);
  for (const peer of ["react", "react-dom"])
    if (pkg.peerDependenciesMeta?.[peer]?.optional !== true)
      fail(`jali's peer ${peer} must be optional (peerDependenciesMeta)`);
  if (pkg.dependencies && Object.keys(pkg.dependencies).length)
    fail(`jali has runtime dependencies: ${Object.keys(pkg.dependencies).join(", ")}`);

  // A banner needs its own unmapped line. Check the source of a real statement.
  const liteFile = join(pkgDir, "dist", "lite.js");
  const source = JSON.parse(readFileSync(liteFile + ".map", "utf8"));
  const line = readFileSync(liteFile, "utf8")
    .split("\n")
    .findIndex((text) => text.includes("function tabIndex("));
  const entry = new SourceMap(source).findEntry(line, 1);
  const original = source.sourcesContent[source.sources.indexOf(entry.originalSource)];
  if (!original?.split("\n")[entry.originalLine]?.includes("function tabIndex("))
    fail("the client banner shifted the Lite source map");

  // ---------- "use client": on React's files only ----------
  const dist = join(pkgDir, "dist");
  const FRAMEWORK_FREE =
    /^(index|adapter|vanilla|testing|url|persist|layout|core-[\w-]+|rolldown-runtime-[\w-]+)\.js$/;
  for (const f of readdirSync(dist).filter((f) => f.endsWith(".js"))) {
    const client = readFileSync(join(dist, f), "utf8").startsWith('"use client";');
    if (FRAMEWORK_FREE.test(f) ? client : !client)
      fail(`jali's dist/${f} ${client ? "starts" : "doesn't start"} with "use client"`);
    if (FRAMEWORK_FREE.test(f) && /from "react/.test(readFileSync(join(dist, f), "utf8")))
      fail(`jali's dist/${f} is framework-free, but imports React`);
  }

  // ---------- every type a public signature names is exported (tooling/public-types.mjs) ----------
  for (const { type, from } of publicTypes(dist))
    fail(`${type} is named by a public signature (from ${from}) but no app entry exports it`);

  // ---------- the app: examples/minimal, with the repo's React and fonts beside the tarballs ----------
  const minimal = join(root, "examples", "minimal");
  cpSync(join(minimal, "src"), join(app, "src"), { recursive: true });
  cpSync(join(minimal, "index.html"), join(app, "index.html"));
  const link = (from, name) => {
    const to = join(app, "node_modules", name);
    mkdirSync(dirname(to), { recursive: true });
    symlinkSync(
      join(from, "node_modules", name),
      to,
      process.platform === "win32" ? "junction" : "dir",
    );
  };
  for (const name of ["react", "react-dom", "@fontsource/atkinson-hyperlegible-next"])
    link(minimal, name);
  link(minimal, "@fontsource/atkinson-hyperlegible-mono");
  for (const name of ["@types/react", "@types/react-dom", "jsdom"]) link(root, name);
  writeFileSync(join(app, "package.json"), '{ "name": "pack-check-app", "type": "module" }\n');

  // ---------- types ----------
  for (const entry of ["lite.tsx", "compact.tsx"])
    cpSync(join(root, "examples", "data-studio", "src", entry), join(app, "src", entry));
  // `Register` declared on "jali-layout" types the React hooks; jali-layout/testing's helpers take a typed workspace.
  writeFileSync(
    join(app, "src", "register.tsx"),
    `import { createJali, row } from "jali-layout";
import { definePane, usePane, useJali } from "jali-layout/react";
import { createTestJali, reportUnsaved } from "jali-layout/testing";
const note = definePane("note", { params: { id: Number }, title: "Note", Component: () => null });
export const jali = createJali({ panes: [note], layout: row(note({ id: 1 })) });
declare module "jali-layout" {
  interface Register {
    jali: typeof jali;
  }
}
export function Body() {
  const id: number = usePane(note).params.id;
  useJali().actions.openBeside("a", note({ id }));
  // @ts-expect-error: no kind "nope" is registered
  useJali().actions.openBeside("a", { kind: "nope", params: {} });
  return null;
}
const test = createTestJali({ panes: [note], layout: row(note({ id: 1 })) });
reportUnsaved(test.jali, "a", "a note");
const loc: string = test.location.search();
void loc;
`,
  );
  writeFileSync(
    join(app, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "es2022",
        module: "esnext",
        moduleResolution: "bundler",
        jsx: "react-jsx",
        strict: true,
        noEmit: true,
        skipLibCheck: false,
        types: [],
      },
      include: [
        "src/compact.tsx",
        "src/lite.tsx",
        "src/main.tsx",
        "src/register.tsx",
        "src/css.d.ts",
      ],
    }),
  );
  writeFileSync(join(app, "src", "css.d.ts"), 'declare module "*.css";\n');
  try {
    run(join(root, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"], app);
  } catch (e) {
    fail(`the app doesn't typecheck against the packed types:\n${e.stdout ?? ""}${e.stderr ?? ""}`);
  }

  // ---------- types, without a browser ----------
  // A Node program that uses only the framework-free entries typechecks with no DOM library of its own: no `lib: DOM`,
  // no @types, and every declaration checked (skipLibCheck: false).
  const headless = join(app, "headless");
  mkdirSync(headless, { recursive: true });
  writeFileSync(
    join(headless, "main.ts"),
    `import { createJali, memoryLocation, memoryStorage, row, pane } from "jali-layout";
import { urlSync } from "jali-layout/url";
// @ts-expect-error A headless import must not introduce browser globals.
type UnexpectedDocument = typeof document;
const note = { kind: "note", title: "Note", params: { id: Number } };
const jali = createJali({
  panes: [note],
  layout: row(pane({ kind: "note", params: { id: 1 } }), pane({ kind: "note", params: { id: 2 } })),
  features: [urlSync({ location: memoryLocation() })],
  storage: memoryStorage(),
  size: { width: 1200, height: 800 },
});
const ids: string[] = jali.model().panes.map((p) => p.id);
if (ids.length !== 2 || !jali.actions.close(ids[0]).ok || jali.model().panes.length !== 1)
  throw new Error("the packed core could not close a pane");
if (!jali.actions.undo().ok || jali.model().panes.map(p => p.id).join() !== ids.join())
  throw new Error("the packed core could not restore the original panes");
jali.destroy();
`,
  );
  writeFileSync(
    join(headless, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "es2023",
        lib: ["ES2023"],
        module: "nodenext",
        moduleResolution: "nodenext",
        strict: true,
        noEmit: false,
        skipLibCheck: false,
        types: [],
      },
      include: ["main.ts"],
    }),
  );
  try {
    run(join(root, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"], headless);
  } catch (e) {
    const out = `${e.stdout ?? ""}${e.stderr ?? ""}`;
    const count = (out.match(/error TS/g) ?? []).length;
    fail(
      `a Node program (lib: ES2023, no DOM) doesn't typecheck against the packed types (${count} errors):\n${out.split("\n").slice(0, 20).join("\n")}`,
    );
  }

  // Run the emitted consumer against the compressed tarball, independently of source tests.
  run(process.execPath, ["main.js"], headless, { ...process.env, NODE_ENV: "production" });

  // ---------- the build ----------
  const { build, defaultClientConditions } = await import(
    pathToFileURL(
      join(root, "examples", "minimal", "node_modules", "vite-plus", "dist", "index.js"),
    ).href
  ).catch(() => import("vite-plus"));
  const react = (await import("@vitejs/plugin-react")).default;
  const out = await build({
    configFile: false,
    root: app,
    logLevel: "error",
    cacheDir: join(work, "vite-cache"),
    plugins: [react()],
    resolve: { conditions: [...defaultClientConditions] },
    build: { write: false, minify: true },
  });
  const chunks = (Array.isArray(out) ? out : [out])
    .flatMap((o) => o.output)
    .filter((c) => c.type === "chunk");
  const code = chunks.map((c) => c.code).join("\n");
  if (!code.includes("Open the next note beside")) fail("the app's build lacks the app");
  if (!code.includes("data-jali-icon")) fail("the app's build lacks Jali's icons");
  if (/packages\/(core|react|jali)\/src\//.test(code))
    fail("the app's build reached the workspace's source");
  console.log(
    `pack-check: examples/minimal built from the tarball, ${(code.length / 1024).toFixed(1)} KB of JavaScript`,
  );

  // Build each renderer separately. The full entry must not mask a missing export.
  for (const [entry, selector, marker] of [
    ["lite", ".jali-lite-grip", "jali-lite-body"],
    ["compact", ".jali-compact", "jali-compact"],
  ]) {
    const built = await build({
      configFile: false,
      root: app,
      logLevel: "error",
      cacheDir: join(work, "vite-cache"),
      plugins: [react()],
      build: { write: false, rolldownOptions: { input: join(app, "src", entry + ".tsx") } },
    });
    const files = (Array.isArray(built) ? built : [built]).flatMap((o) => o.output);
    if (!files.some((c) => c.type === "asset" && String(c.source).includes(selector)))
      fail(entry + " CSS missing from the packed example");
    if (!files.some((c) => c.type === "chunk" && c.code.includes(marker)))
      fail(entry + " renderer missing from the packed example");
  }

  // ---------- server render, then hydrate ----------
  writeFileSync(
    join(app, "ssr.mjs"),
    `
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { JSDOM } from "jsdom";
import { useEffect } from "react";
import { createJali, memoryLocation, memoryStorage, pane, row } from "jali-layout";
import { JaliRoot, definePane, usePaneState } from "jali-layout/react";
import { urlSync } from "jali-layout/url";
import { defaultFeatures } from "jali-layout/features";

const note = definePane("note", { params: { id: Number }, title: ({ id }) => "Note " + id,
  Component: ({ params }) => h("p", null, "Note body " + params.id) });
// A draft the browser keeps (usePaneState): a returning reader's, which the server can't know.
let typing = false;
const draft = definePane("draft", { params: { id: Number }, title: "Draft",
  Component: () => {
    const [text, setText] = usePaneState("draft", "");
    // Typed as it mounts: before the instance starts, so no save is waiting for it when it unmounts.
    useEffect(() => { if (typing) setText("kept draft"); }, []);
    return h("p", null, "Draft: " + (text || "(empty)"));
  } });
const make = (storage = memoryStorage()) => createJali({ panes: [note, draft],
  layout: row(pane(draft({ id: 1 }), { id: "d" }), note({ id: 2 })),
  features: [...defaultFeatures(), urlSync({ location: memoryLocation() })], storage,
  size: { width: 1200, height: 800 },
  moveFocus: false });
const html = renderToString(h(JaliRoot, { jali: make() }));
if (!html.includes("Draft: (empty)")) throw new Error("the server render lacks the draft pane");
if (!html.includes("Note body 2")) throw new Error("the server render lacks the panes");
const dom = new JSDOM("<!doctype html><div id=root>" + html + "</div>", { pretendToBeVisual: true });
const quiet = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
for (const k of ["window", "document", "HTMLElement", "Element", "Node", "MutationObserver", "getComputedStyle",
  "requestAnimationFrame", "cancelAnimationFrame"])
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
dom.window.matchMedia ??= quiet;
// jsdom lays nothing out: every element is the window's size, so the panes have room to show their content.
for (const [k, v] of [["clientWidth", 1212], ["clientHeight", 812]])
  Object.defineProperty(dom.window.HTMLElement.prototype, k, { get: () => v, configurable: true });
globalThis.matchMedia = dom.window.matchMedia;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createRoot, hydrateRoot } = await import("react-dom/client");
const { act } = (await import("react")).default;
// An earlier visit: the reader typed a draft, which is kept when the workspace goes away.
const kept = memoryStorage();
const earlier = document.createElement("div");
earlier.style.height = "800px";
document.body.append(earlier);
const visit = make(kept);
const first = createRoot(earlier);
typing = true;
await act(async () => first.render(h(JaliRoot, { jali: visit })));
typing = false;
await act(async () => first.unmount());
visit.destroy();
earlier.remove();
const errors = [];
await act(async () => {
  hydrateRoot(document.getElementById("root"), h(JaliRoot, { jali: make(kept) }), {
    onRecoverableError: (e) => errors.push(String(e)),
  });
});
if (errors.length) throw new Error("hydration recovered from: " + errors.join("; "));
if (!document.body.textContent.includes("Note body 2")) throw new Error("hydration lost the panes");
if (!document.body.textContent.includes("Draft: kept draft"))
  throw new Error("hydration lost the draft the browser kept");
console.log("pack-check: rendered on the server and hydrated a returning reader's draft, with no mismatch");
`,
  );
  try {
    process.stdout.write(
      run(process.execPath, ["ssr.mjs"], app, { ...process.env, NODE_ENV: "development" }),
    );
  } catch (e) {
    fail(`server render and hydrate failed:\n${e.stdout ?? ""}${e.stderr ?? ""}`);
  }
} catch (e) {
  fail(e.stack ?? String(e));
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`pack-check: ${failures.length} problem${failures.length === 1 ? "" : "s"}`);
  process.exit(1);
}
console.log("pack-check: ok");
