#!/usr/bin/env node
/**
 * What an app ships of Jali. Builds each scenario in tooling/size/ with `vp build` in production mode against the
 * packed dist (run `pnpm build:packages` first; `pnpm size` does), each package in a chunk of its own, and prints
 * minified and gzipped bytes per package. Fails when a package's share of a scenario is over its budget. Also builds
 * the same kind of minimal app with each peer library (PEERS), and prints their gzipped JS and CSS beside Jali's:
 * reported only, never gated.
 *
 *   node tooling/size.mjs              every scenario, with the budget check
 *   node tooling/size.mjs minimal      one scenario (peers include dockview, flexlayout, mosaic, workspace, resizable-panels)
 *   node tooling/size.mjs --modules    also list the source files of @jali/* each scenario ships, largest first
 *   node tooling/size.mjs --json       the numbers as JSON
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Gzipped KB budgets per scenario and package: about 5% over what each ships, re-set at the end of the stabilisation
// round (23 Nov 2026, the owner's decision). The round's correctness work (undo that reverses the operation, the
// designed read API, links and history, the commit model and its checks, copies at the door, Safari focus) took the
// minimal app's core from 56.5 to 61.0 KB, past the budgets set after phase 3b, and a size pass took back what it could
// without changing behaviour. Budgets that every scenario was over guarded nothing; set from what ships, the next
// change that grows it fails and has to say why. The next round sets a hard target from these numbers and the peers'.
// docs/DECISIONS.md, "Stabilisation step 8: the size pass and new budgets", has the numbers; "Phase 3b's size" has
// what each feature adds over the floor.
//
// Raised again on 28 Nov 2026 (the owner's decision): splitting the functions fallow found over the complexity limits
// cost about 2.6 KB in core and 2 KB in React. Each budget is what ships plus about 1%, as before; docs/DECISIONS.md,
// "Smaller functions cost about 4.6 KB gzipped", has the numbers.
//
// Re-split on 29 Nov 2026 (the owner's decision, the React restructure): React's framework-free code moved into core
// (the tab groups, a pane's host, measuring, pressed() and Pop out's window), so core's share grew and React's shrank.
// Each JS budget is again what that package ships plus about 1.2%, rounded up to 0.1 KB; the stylesheet's stays 8.9.
// docs/DECISIONS.md, "Framework-free code is core's: the budgets re-split", has the table.
//
// Raised on 8 Dec 2026 (the owner's decision, Docks #100): adding `createJali({ inset })`, the `dock` part entry, and
// the optional `env.docks` / `docks.layer` hooks added ~0.4–0.5 KB gzipped to core and ~0.05 KB to React while shipping
// zero dock engine, React chrome, messages, or CSS in non-dock builds. Budgets sit at shipped + ~1% (rounded up to 0.1 KB).
// Raised on 10 Dec 2026 (the owner's decision, Phase 1 docks around curated pages): DockFrame, measured per-side
// chrome, side-dock height probing/bisection with width caching, and unified content/pane insets live strictly in the
// opt-in `+docks` bundle (0 KB added to all 15 non-dock scenarios). `+docks` budgets sit at shipped + ~1% (core 71.9 ->
// 72.6, React 31.3 -> 31.6, CSS 7.3 -> 7.4 KB).
// Raised on 10 Dec 2026 (Phase 1 fixes, flagged for the owner): the hold that lets a Header sized in script settle,
// its slow-echo backstop and J107 live in DocksLayer, so only `+docks` React grew (31.5 -> 32.1 shipped, budget 32.5).
// Raised on 20 Dec 2026 (Resize & startup perf, #204): O(1) model tree index, plain-fit cache, cached divider geometry
// and direction in core (+0.4 KB gz), plus direct DOM rect/divider painting, shared narrow-header ResizeObserver pool,
// per-store revision classification in useDerived/useCan, shared matchMedia query and lazy divider handles in React
// (+2.1 KB gz; 0 KB in lite/compact). Raised budgets sit at shipped + ~1% (rounded up to 0.1 KB).
const BUDGETS = {
  lite: { core: 8.9, react: 3.1, css: 0.8, phosphor: 0 },
  compact: { core: 58.6, react: 1.3, css: 0.5, phosphor: 0 },
  persisted: { core: 65.1, react: 29.3, css: 6.8, phosphor: 0 },
  bare: { core: 64.7, react: 29.3, css: 6.8, phosphor: 0 },
  minimal: { core: 69.2, react: 29.3, css: 6.8, phosphor: 0 },
  full: { core: 78.2, react: 34.2, css: 8.9, phosphor: 1.7 },
  "own-icons": { core: 71.2, react: 32.5, css: 8.9, phosphor: 0 },
  headless: { core: 58.3 },
  layout: { core: 12.5 },
  "+url": { core: 69.2, react: 29.3, css: 6.8 },
  "+palette": { core: 65.1, react: 30.4, css: 7.5 },
  "+settings": { core: 65.1, react: 30.2, css: 7.5 },
  "+chooser": { core: 65.2, react: 30.7, css: 7.5 },
  "+rename": { core: 64.8, react: 29.8, css: 6.8 },
  "+popOut": { core: 66.1, react: 29.3, css: 6.8 },
  "+pressed": { core: 65.2, react: 29.4, css: 6.8 },
  "+defaults": { core: 71.1, react: 32, css: 7.5 },
  "+page": { core: 71.2, react: 30.5, css: 7.5 },
  "+docks": { core: 72.7, react: 34.7, css: 7.4 },
};

// What each feature brings, by source file: no scenario without the feature may ship any of it (more than a stray
// mapping's few bytes). Words live in one file, one export per feature, so they are checked by scenario too.
const FEATURE_FILES = {
  compact: ["jali/src/compact/Root.tsx"],
  lite: ["jali/src/lite/Root.tsx", "jali/src/lite/preferences.ts", "jali/src/lite/keys.ts"],
  url: [
    "core/src/url/arrive.ts",
    "core/src/url/feature.ts",
    "core/src/url/search.ts",
    "core/src/url/sizes.ts",
    "core/src/url/sync.ts",
  ],
  palette: ["react/src/dialogs/Palette.tsx"],
  settings: ["react/src/dialogs/Settings.tsx"],
  chooser: [
    "react/src/dialogs/Chooser.tsx",
    "core/src/actions/merge-targets.ts",
    "core/src/actions/choose.ts",
  ],
  persist: ["core/src/features/persist-layout.ts"],
  rename: [
    "react/src/pane/RenameField.tsx",
    "core/src/features/rename.ts",
    "core/src/actions/rename.ts",
  ],
  popOut: ["react/src/features/pop-out.ts", "core/src/features/pop-out.ts"],
  pressed: ["react/src/features/pressed.ts", "core/src/features/pressed.ts"],
  docks: [
    "core/src/docks/engine.ts",
    "core/src/docks/geometry.ts",
    "core/src/docks/feature.ts",
    "react/src/docks/DocksLayer.tsx",
    "react/src/docks/DockHeader.tsx",
    "react/src/docks/DockDivider.tsx",
    "react/src/docks/feature.ts",
  ],
  page: [
    "core/src/page/engine.ts",
    "core/src/page/modes.ts",
    "core/src/page/views.ts",
    "core/src/page/policy.ts",
    "core/src/page/commands.ts",
    "core/src/page/layouts.ts",
    "core/src/page/state.ts",
    "core/src/page/messages.ts",
    "core/src/page/prefs.ts",
    "react/src/page/PageBar.tsx",
    "react/src/page/PageTabs.tsx",
    "react/src/page/CuratedPage.tsx",
    "react/src/page/Ghost.tsx",
    "react/src/page/PageSettings.tsx",
  ],
};
// Development-only code, which no production build ships (dev-options.ts: unknown options and where they went;
// dev-links.ts: links in a layout that go nowhere).
const DEV_ONLY = ["core/src/dev-options.ts", "core/src/layout/dev-links.ts"];
const without = (...have) =>
  Object.entries(FEATURE_FILES)
    .filter(([name]) => !have.includes(name))
    .flatMap(([, files]) => files)
    .concat(have.includes("url") || have.includes("page") ? [] : ["core/src/layout/codec/codec.ts"])
    .concat(DEV_ONLY);

// The per-feature scenarios: the floor (bare.tsx) and one feature, written as they
// run (tooling/size/.entries/). Each one's budget is set from what it ships (BUDGETS).
const FEATURE_SCENARIOS = {
  url: { imports: 'import { urlSync } from "jali-layout/url";', features: "[urlSync()]" },
  palette: { imports: 'import { palette } from "jali-layout/palette";', features: "[palette()]" },
  settings: {
    imports: 'import { settings } from "jali-layout/settings";',
    features: "[settings()]",
  },
  chooser: { imports: 'import { chooser } from "jali-layout/chooser";', features: "[chooser()]" },
  rename: {
    imports: 'import { rename } from "jali-layout/rename";',
    features: "[rename({ run: () => {} })]",
  },
  popOut: { imports: 'import { popOut } from "jali-layout/pop-out";', features: "[popOut()]" },
  pressed: { imports: 'import { pressed } from "jali-layout/pressed";', features: "[pressed()]" },
  docks: {
    imports: 'import { dock, docks } from "jali-layout/docks";\nimport "jali-layout/docks.css";',
    features: '[docks([dock("aux", note({ id: 99 }))])]',
  },
  defaults: {
    imports: 'import { defaultFeatures } from "jali-layout/features";',
    features: "defaultFeatures()",
  },
};

// Scenario → entry file in tooling/size/ (or a generated one); gzipped budgets in KB (BUDGETS); and source files it
// must not ship.
const SCENARIOS = {
  lite: {
    entry: "../../examples/data-studio/src/lite.tsx",
    budget: BUDGETS.lite,
    mustNotShip: [
      ...without("lite"),
      "core/src/state/store.ts",
      "core/src/actions/index.ts",
      "react/src/JaliRoot.tsx",
    ],
  },
  // The floor: one kind, a starting layout, no feature, no curated page, no launcher.
  bare: { entry: "bare.tsx", budget: BUDGETS.bare, mustNotShip: without() },
  compact: {
    entry: "../../examples/data-studio/src/compact.tsx",
    budget: BUDGETS.compact,
    mustNotShip: [
      ...without("persist", "compact"),
      "react/src/JaliRoot.tsx",
      "react/src/icons/default-paths.ts",
      "react/src/pane/PaneMenu.tsx",
      "react/src/pane/HeaderActions.tsx",
    ],
  },
  persisted: { entry: "persisted.tsx", budget: BUDGETS.persisted, mustNotShip: without("persist") },
  // examples/minimal without its fonts: the floor and the address (`urlSync()`).
  minimal: { entry: "minimal.tsx", budget: BUDGETS.minimal, mustNotShip: without("url") },
  // Every feature: defaultFeatures(), rename and pop out, a curated page, presets, a launcher, host commands and hooks.
  full: {
    entry: "full.tsx",
    budget: BUDGETS.full,
    mustNotShip: [...DEV_ONLY, ...FEATURE_FILES.lite, ...FEATURE_FILES.compact],
  },
  // examples/own-icons: the host's own icon for every name, with defaultFeatures()'s features and rename.
  "own-icons": {
    entry: "../../examples/own-icons/src/main.tsx",
    budget: BUDGETS["own-icons"],
    mustNotShip: without("url", "palette", "settings", "chooser", "pressed", "rename"),
  },
  // The workspace without React, and without any feature.
  headless: { entry: "headless.ts", budget: BUDGETS.headless, mustNotShip: without() },
  // Only the pure layout tree: the builders and the `layout` namespace. No workspace, keyboard or curated page.
  layout: {
    entry: "layout.ts",
    budget: BUDGETS.layout,
    mustNotShip: [
      "core/src/state/store.ts",
      "core/src/state/apply.ts",
      "core/src/commands/keyboard.ts",
      "core/src/commands/registry.ts",
      // It encodes and decodes a layout on purpose, so the codec is its to ship.
      ...without().filter((file) => file !== "core/src/layout/codec/codec.ts"),
    ],
  },
  // Each feature on its own, over the floor: what that feature adds.
  ...Object.fromEntries(
    Object.keys(FEATURE_SCENARIOS).map((name) => [
      `+${name}`,
      {
        entry: null,
        feature: name,
        budget: BUDGETS[`+${name}`],
        mustNotShip:
          name === "defaults"
            ? without("url", "palette", "settings", "chooser", "pressed")
            : without(name),
      },
    ]),
  ),
  // A curated page over the floor (definePage, from jali-layout/page).
  "+page": { entry: "page.tsx", budget: BUDGETS["+page"], mustNotShip: without("page") },
};

/** Optional per-feature stylesheets added over `base.css` for each feature scenario. */
const EXTRA_CSS = {
  palette: ["dialogs.css"],
  settings: ["dialogs.css"],
  chooser: ["dialogs.css"],
  popOut: ["popout.css"],
  defaults: ["dialogs.css"],
};

/** The entry of a generated feature scenario: bare.tsx with the feature's import and `features`. */
function featureEntry(name) {
  const { imports, features } = FEATURE_SCENARIOS[name];
  const bare = readFileSync(join(root, "tooling/size/bare.tsx"), "utf8");
  const cssImports = ["base.css", ...(EXTRA_CSS[name] ?? [])]
    .map((file) => `import "jali-layout/${file}";`)
    .join("\n");
  // Beside the scenarios, so it resolves React as they do; git ignores the folder.
  const dir = join(root, "tooling", "size", ".entries");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name}.tsx`);
  const css = 'import "jali-layout/base.css";';
  const start = "const jali = createJali({";
  if (!bare.includes(css) || !bare.includes(start))
    throw new Error("Cannot inject feature into tooling/size/bare.tsx for " + name);
  writeFileSync(
    file,
    bare
      .replace(css, imports + "\n" + cssImports)
      .replace(start, start + "\n  features: " + features + ","),
  );
  return file;
}

// Two groups side by side, except Workspace which mirrors the persisted example.
// Versions are pinned in tooling/package.json. Each example imports its own styles.
// Reported, never gated: no budget, and nothing here can fail the run (docs/DECISIONS.md, "Stabilisation step 8").
const PEERS = {
  dockview: { entry: "peers/dockview.tsx", label: "Dockview", pkg: "dockview-react" },
  flexlayout: { entry: "peers/flexlayout.tsx", label: "FlexLayout", pkg: "flexlayout-react" },
  mosaic: { entry: "peers/mosaic.tsx", label: "react-mosaic", pkg: "react-mosaic-component" },
  workspace: { entry: "peers/workspace.tsx", label: "Workspace", pkg: "react-resizable-panels" },
  "resizable-panels": {
    entry: "peers/resizable-panels.tsx",
    label: "Panel Group",
    pkg: "react-resizable-panels",
  },
};

const PACKAGES = {
  core: "jali-core",
  react: "jali-react",
  react_dom: "react",
  phosphor: "phosphor",
};

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith("--"));
const showModules = args.includes("--modules");
const asJson = args.includes("--json");

if (!existsSync(join(root, "packages", "jali", "dist", "index.js")))
  throw new Error("packages/jali/dist is missing: run pnpm build:packages first");

const kb = (n) => (n / 1024).toFixed(1);
const gz = (buf) => gzipSync(buf, { level: 9 }).length;

// ---------- source maps: which source file each shipped byte comes from ----------
const B64 = Object.fromEntries(
  [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"].map((c, i) => [c, i]),
);
function vlq(segment) {
  const out = [];
  let value = 0;
  let shift = 0;
  for (const c of segment) {
    const digit = B64[c];
    value += (digit & 31) << shift;
    if (digit & 32) shift += 5;
    else {
      out.push(value & 1 ? -(value >>> 1) : value >>> 1);
      value = shift = 0;
    }
  }
  return out;
}
/** Bytes of `code` per source file of `map`, minified (generated columns between one mapping and the next). */
function bytesPerSource(code, map) {
  const lines = code.split("\n");
  const per = {};
  let source = 0;
  map.mappings.split(";").forEach((line, row) => {
    let col = 0;
    const segs = line ? line.split(",").map(vlq) : [];
    const starts = [];
    for (const seg of segs) {
      col += seg[0];
      if (seg.length > 1) source += seg[1];
      starts.push([col, seg.length > 1 ? source : -1]);
    }
    const len = (lines[row] ?? "").length;
    starts.forEach(([c, src], i) => {
      if (src < 0) return;
      const name = map.sources[src];
      per[name] = (per[name] ?? 0) + ((starts[i + 1]?.[0] ?? len) - c);
    });
  });
  return per;
}

function build(name, entry, peer = false) {
  execFileSync("pnpm", ["exec", "vp", "build", "--config", "tooling/size/vite.config.ts"], {
    cwd: root,
    // pnpm is pnpm.cmd on Windows, which only a shell finds.
    shell: process.platform === "win32",
    env: {
      ...process.env,
      SIZE_SCENARIO: name.replace("+", "plus-"),
      SIZE_ENTRY: entry,
      ...(peer ? { SIZE_PEER: "1" } : {}),
      NODE_ENV: "production",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  const assets = join(root, "node_modules", ".size", name.replace("+", "plus-"), "assets");
  const parts = {};
  const modules = {};
  for (const file of readdirSync(assets)) {
    if (file.endsWith(".map")) continue;
    const chunk = file.replace(/-[\w-]{8}\.(js|css)$/, "");
    const ext = file.endsWith(".css") ? "css" : "js";
    // A peer's CSS is all its library's (the app has none); its JS is the "peer" chunk (lib) and a few lines of app.
    const key = peer
      ? ext === "css"
        ? "css"
        : chunk === "peer"
          ? "lib"
          : chunk === "react"
            ? "react_dom"
            : "app"
      : ext === "css"
        ? chunk === "jali-react"
          ? "css"
          : "app"
        : (Object.entries(PACKAGES).find(([, c]) => c === chunk)?.[0] ?? "app");
    const buf = readFileSync(join(assets, file));
    parts[key] ??= { min: 0, gzip: 0 };
    parts[key].min += buf.length;
    parts[key].gzip += gz(buf);
    if (ext === "js" && existsSync(join(assets, `${file}.map`))) {
      const map = JSON.parse(readFileSync(join(assets, `${file}.map`), "utf8"));
      for (const [src, n] of Object.entries(bytesPerSource(buf.toString("utf8"), map))) {
        const id = src.replace(/^.*?packages[\\/]/, "").replace(/^.*node_modules[\\/]/, "");
        modules[id] = (modules[id] ?? 0) + n;
      }
    }
  }
  return { parts, modules };
}

const results = {};
let failed = false;
for (const [name, { entry, feature, budget }] of Object.entries(SCENARIOS)) {
  if (only.length && !only.includes(name)) continue;
  const { parts, modules } = build(name, entry ?? featureEntry(feature));
  const over = Object.entries(budget).filter(([k, limit]) => (parts[k]?.gzip ?? 0) / 1024 > limit);
  const leaks = (SCENARIOS[name].mustNotShip ?? []).filter((src) => (modules[src] ?? 0) > 50);
  if (over.length || leaks.length) failed = true;
  results[name] = { parts, budget, over: over.map(([k]) => k), leaks, modules };
}

// The peers: built the same way, never checked against anything.
const peers = {};
for (const [name, { entry, label, pkg }] of Object.entries(PEERS)) {
  if (only.length && !only.includes(name) && !only.includes("peers")) continue;
  const version = JSON.parse(
    readFileSync(join(root, "tooling", "node_modules", pkg, "package.json"), "utf8"),
  ).version;
  peers[name] = { label, pkg, version, parts: build(`peer-${name}`, entry, true).parts };
}
/** Gzipped KB of JS and of CSS, for one scenario's parts: the library's own code, not React or the app. */
const jaliShare = ({ parts }) => [
  ((parts.core?.gzip ?? 0) + (parts.react?.gzip ?? 0) + (parts.phosphor?.gzip ?? 0)) / 1024,
  (parts.css?.gzip ?? 0) / 1024,
];
const peerShare = ({ parts }) => [(parts.lib?.gzip ?? 0) / 1024, (parts.css?.gzip ?? 0) / 1024];

if (asJson) {
  for (const r of Object.values(results)) delete r.modules;
  console.log(JSON.stringify({ ...results, peers }, null, 2));
} else {
  const cols = ["core", "react", "css", "phosphor", "react_dom", "app"];
  const head = ["scenario", "jali (core)", "jali (react)", "css", "phosphor", "react-dom", "app"];
  console.log("Minified / gzipped KiB, per package (budget on gzipped, in brackets)\n");
  console.log(head.map((h, i) => (i ? h.padStart(20) : h.padEnd(12))).join(""));
  for (const [name, { parts, budget, over }] of Object.entries(results)) {
    const cells = cols.map((c) => {
      const p = parts[c];
      const cell = p ? `${kb(p.min)} / ${kb(p.gzip)}` : "-";
      const b = budget[c] ? ` [${budget[c]}]` : "";
      return `${cell}${b}${over.includes(c) ? "!" : ""}`.padStart(20);
    });
    console.log(name.padEnd(12) + cells.join(""));
  }
  if (Object.keys(peers).length) {
    const rows = [
      ...["bare", "lite", "compact", "persisted", "minimal", "full"]
        .filter((n) => results[n])
        .map((n) => [`Jali ${n}`, "", ...jaliShare(results[n])]),
      ...Object.values(peers).map((p) => [p.label, p.version, ...peerShare(p)]),
    ];
    console.log("\nProduction examples (different layouts), gzipped KiB of library JS and CSS");
    console.log("(its dependencies counted, React and the app's few lines not)\n");
    console.log(
      "library".padEnd(26) +
        "version".padEnd(12) +
        "JS".padStart(9) +
        "CSS".padStart(9) +
        "total".padStart(9),
    );
    for (const [label, version, js, css] of rows)
      console.log(
        label.padEnd(26) +
          version.padEnd(12) +
          kb(js * 1024).padStart(9) +
          kb(css * 1024).padStart(9) +
          kb((js + css) * 1024).padStart(9),
      );
  }
  if (showModules)
    for (const [name, { modules }] of Object.entries(results)) {
      console.log(`\n${name}: @jali source files shipped (minified bytes)`);
      const rows = Object.entries(modules)
        .filter(([id]) => /^(core|react|jali)[\\/]src/.test(id))
        .sort((a, b) => b[1] - a[1]);
      for (const [id, n] of rows) console.log(`  ${String(n).padStart(7)}  ${id}`);
    }
}

if (failed) {
  for (const [name, { over, leaks }] of Object.entries(results)) {
    for (const k of over) console.error(`size: ${name} ships more ${k} than its budget`);
    for (const src of leaks) console.error(`size: ${name} ships ${src}, which it should not`);
  }
  process.exit(1);
}
