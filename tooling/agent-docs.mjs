#!/usr/bin/env node
/**
 * Writes the docs into the published package as Markdown (packages/jali/docs/), so a coding agent reads the docs of
 * the version that is installed: node_modules/jali-layout/docs/README.md lists every page. The pages are the docs site's own, in
 * reading order, through the same `toMarkdown` as "View as Markdown", with links made relative to the files.
 *
 *   pnpm agent-docs           write them
 *   pnpm agent-docs --check   fail if they are out of date (the docs test runs this)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite-plus";
// The docs site, for links to pages that aren't Markdown here (the home page, the examples).
import { SITE_URL } from "../apps/docs/src/site/site-url.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const docsApp = join(root, "apps/docs");
export const OUT = join(root, "packages/jali/docs");

/**
 * A site anchor as the heading's anchor in rendered Markdown (GitHub's rule, which most viewers follow): lower case,
 * punctuation dropped, spaces as hyphens. `#layout.arrange` → `#layoutarrange`, `#UrlSyncOptions` → `#urlsyncoptions`.
 */
const slug = (anchor) =>
  decodeURIComponent(anchor)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");

/** Every file to write, by path under docs/: README.md plus one per page. */
export async function render() {
  const server = await createServer({
    // The site is Astro now and has no vite.config. The sources are plain modules (the pages are read as text with
    // `?raw`), so no MDX or Astro plugin is needed here.
    configFile: false,
    root: docsApp,
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    // jali (and the workspace packages it is made of) from their source, as the site has them: without this the SSR
    // loader takes the packages' dist, which is only as fresh as the last build.
    ssr: {
      noExternal: [/^@jali\//, /^jali-layout(\/|$)/],
      resolve: { conditions: ["source"], externalConditions: ["source"] },
    },
  });
  try {
    const { pageAt } = await server.ssrLoadModule("/src/site/sources.ts");
    const { readingOrder: order } = await server.ssrLoadModule("/src/site/nav.ts");
    const { toMarkdown } = await server.ssrLoadModule("/src/site/markdown/index.ts");
    const fileOf = (path) => `${path.replace(/^\//, "")}.md`;
    const known = new Set(order.map((p) => p.path));
    const files = new Map();
    for (const item of order) {
      const page = pageAt(item.path);
      const here = dirname(fileOf(item.path));
      const link = (href) => {
        const m = /^(\/[^#?]*)(#.*)?$/.exec(href);
        // A page the docs don't have as Markdown (the home page, an example) keeps its site URL.
        if (!m || !known.has(m[1])) return href.startsWith("/") ? `${SITE_URL}${href}` : href;
        return `${relative(here, fileOf(m[1])).split(sep).join("/") || fileOf(m[1])}${m[2] ? `#${slug(m[2].slice(1))}` : ""}`;
      };
      const md = toMarkdown(page, { link });
      files.set(fileOf(item.path), md);
    }
    const version = JSON.parse(
      readFileSync(join(root, "packages/jali/package.json"), "utf8"),
    ).version;
    let section = "";
    const index = [
      "# Jali docs",
      "",
      `Package version: ${version}. If you are reading a source checkout, it may include unreleased features. Check the installed package exports and types before using a new API.`,
      "",
      "Browse [common tasks](guides/tasks.md) to save layouts, protect drafts or fix problems. Start with the [Quickstart](get-started/quickstart.md) for a runnable React example. For an existing app, read [Using Jali with coding agents](get-started/coding-agents.md) and the [action signatures](reference/core/types.md).",
      "",
      "Generated from the docs site by tooling/agent-docs.mjs.",
    ];
    for (const item of order) {
      if (item.section !== section) {
        section = item.section;
        index.push("", `## ${section}`, "");
      }
      index.push(`- [${item.title}](${fileOf(item.path)}): ${pageAt(item.path).summary}`);
    }
    files.set("README.md", `${index.join("\n")}\n`);
    return files;
  } finally {
    await server.close();
  }
}

/** A path under docs/, with "/" on every platform, as the pages are keyed. */
const under = (p) => relative(OUT, p).split(sep).join("/");

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      )
    : [];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await render();
  if (process.argv.includes("--check")) {
    // The skill sends an agent to pages by path: each `docs/….md` it names must be one the docs write.
    const skill = readFileSync(join(root, "skills/jali/SKILL.md"), "utf8");
    const missing = [...skill.matchAll(/`docs\/([\w/-]+\.md)`/g)]
      .map((m) => m[1])
      .filter((f) => !files.has(f));
    if (missing.length) {
      console.error(`skills/jali/SKILL.md names pages the docs don't have: ${missing.join(", ")}`);
      process.exit(1);
    }
    const stale = [...files].filter(([f, md]) => {
      const p = join(OUT, f);
      return !existsSync(p) || readFileSync(p, "utf8") !== md;
    });
    const extra = walk(OUT).filter((p) => !files.has(under(p)));
    if (stale.length || extra.length) {
      console.error(
        `packages/jali/docs is out of date (${[...stale.map(([f]) => f), ...extra.map(under)].join(", ")}): run pnpm agent-docs`,
      );
      process.exit(1);
    }
    console.log(`packages/jali/docs: ${files.size} files, up to date`);
  } else {
    // Files no page writes any more are reported, not removed: move them out by hand.
    const extra = walk(OUT).filter((p) => !files.has(under(p)));
    if (extra.length) console.warn(`not written by any page: ${extra.map(under).join(", ")}`);
    for (const [f, md] of files) {
      mkdirSync(dirname(join(OUT, f)), { recursive: true });
      writeFileSync(join(OUT, f), md);
    }
    console.log(`wrote ${files.size} files to packages/jali/docs`);
  }
}
