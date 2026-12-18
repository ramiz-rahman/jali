/** A short first read. The complete manual remains available as llms-full.txt. */
import type { APIRoute } from "astro";
import { readingOrder } from "../site/nav";
import { markdownUrl } from "../site/sources";

export const GET: APIRoute = ({ site }) => {
  const paths = new Set([
    "/get-started/coding-agents",
    "/get-started/quickstart",
    "/guides/pane-kinds",
    "/reference/core/types",
    "/examples/data-studio",
  ]);
  const lines = [
    "# Jali",
    "",
    "Start with node_modules/jali-layout/docs/README.md for the API that matches the installed version. The site can include unreleased features.",
    "",
    "## Build a workspace",
    "",
    "- Import createJali, row, column and tabs from jali-layout. React apps use definePane and JaliRoot from jali-layout/react and import jali-layout/base.css. Give the root a height.",
    "- Register each kind once per instance. Declare typed params and the minimum usable width. Call the kind with its params to create a reference. Keep secrets out of URLs.",
    "- Pass panes and layout to createJali. Use urlSync() from jali-layout/url for address history. Use jali.model().panes to inspect the workspace.",
    "- Use jali.actions.focus(id), openBeside(id, ref) and move(id, edge). Check result.ok and return result.reason on refusal. Never bypass the host's allow rules.",
    "- Claim only keys your editor handles. Let F6 move focus. Select an item before opening it, report unsaved work, pause hidden panes and share the data cache.",
    "- Test narrow layouts, keyboard navigation, Back, reload and links before shipping.",
    "",
    "## Read next",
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
