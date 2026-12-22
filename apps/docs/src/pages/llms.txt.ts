/** A short first read. The complete manual remains available as llms-full.txt. */
import type { APIRoute } from "astro";
import { releaseGuide } from "../site/release";
import { readingOrder } from "../site/nav";
import { markdownUrl } from "../site/sources";

export const GET: APIRoute = ({ site }) => {
  const paths = new Set([
    "/get-started/coding-agents",
    "/get-started/quickstart",
    "/guides/tasks",
    "/compare/benchmarks",
    "/migrate",
    "/recipes/resizable-panels",
    "/recipes/editor-layout",
    "/recipes/preserve-state",
    "/recipes/responsive-panes",
    "/recipes/save-dashboard",
    "/guides/unsaved-work-and-pane-state",
    "/guides/troubleshooting",
    "/learn/following",
    "/guides/pane-kinds",
    "/reference/overview",
    "/reference/core",
    "/reference/react",
    "/reference/features",
    "/reference/core/types",
    "/guides/url-and-routers",
    "/reference/testing",
    "/examples/data-studio",
  ]);
  const lines = [
    "# Jali",
    "",
    "> Jali is a new layout primitive for React. Panes fold into tabs on narrow screens.",
    "",
    "## Check the version first",
    "",
    "Run `npm ls jali-layout` in the app. Read `node_modules/jali-layout/docs/README.md` and check the installed package exports and types. This site can be ahead of the version you have.",
    "",
    "The compact, Lite, vanilla, docks and floats entries are new in 0.4.0. In 0.3.1, use `jali-layout/react`.",
    "",
    "## Build a React layout",
    "",
    "- Import `createJali` from `jali-layout`, `definePane` and `JaliRoot` from `jali-layout/react`, and `jali-layout/styles.css`. Give the root a height.",
    "- Declare typed params and a minimum width. Use IDs in links. Keep private data in the app.",
    "- Register each kind in `createJali({ panes, layout })`. Add `defaultFeatures()` from `jali-layout/features` for URL history and the command palette.",
    "- Inside a pane, call `openBeside(ref)`. Outside it, call `jali.actions.openBeside(sourcePaneId, ref)`. If `result.ok` is false, report `result.reason`.",
    "- Inspect `jali.model().panes`. Test folding, F6, unsaved edits and, when enabled, reload and Back.",
    "",
    "## Choose a guide",
    "",
    "- [Released docs](" + releaseGuide("/").href + ")",
    "",
    ...readingOrder
      .filter((item) => paths.has(item.path))
      .map((item) => "- [" + item.title + "](" + new URL(markdownUrl(item.path), site).href + ")"),
    "- [Complete manual](" + new URL("/llms-full.txt", site).href + ")",
  ];
  return new Response(lines.join("\n") + "\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
