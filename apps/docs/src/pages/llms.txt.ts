/** A short first read: how to start, then every page with what it covers. The whole manual is llms-full.txt. */
import type { APIRoute } from "astro";
import { releaseGuide } from "../site/release";
import { nav } from "../site/nav";
import { markdownUrl, pageAt } from "../site/sources";

export const GET: APIRoute = ({ site }) => {
  const md = (path: string) => new URL(markdownUrl(path), site).href;
  const released = releaseGuide("/");
  const lines = [
    "# Jali",
    "",
    `> ${pageAt("/").summary}`,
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
    `Building something? Start with the [Quickstart](${md("/get-started/quickstart")}) and [Using Jali with coding agents](${md("/get-started/coding-agents")}). For the version on npm, read the [${released.title}](${released.href}).`,
    ...nav.flatMap(({ title, items }) => [
      "",
      `## ${title}`,
      "",
      ...items.map((item) => `- [${item.title}](${md(item.path)}): ${pageAt(item.path).summary}`),
    ]),
    "",
    "## Optional",
    "",
    `- [Complete manual](${new URL("/llms-full.txt", site).href}): Every page above in one large file.`,
  ];
  return new Response(lines.join("\n") + "\n", {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
