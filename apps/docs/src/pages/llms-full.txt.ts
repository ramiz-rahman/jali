/**
 * /llms-full.txt (https://llmstxt.org): every page of the docs as Markdown, in reading order, in one file, for a
 * coding agent that wants all of it at once. /llms.txt is the index; each page is also at its own address plus ".md".
 */
import type { APIRoute } from "astro";
import { siteMarkdown } from "../site/markdown";
import { readingOrder } from "../site/nav";
import { markdownUrl, pageAt } from "../site/sources";

export const GET: APIRoute = ({ site }) => {
  const parts = [
    `# Jali\n\n> ${pageAt("/").summary}\n\nThis manual can be ahead of the version you have. For the docs that match your installation, start with \`node_modules/jali-layout/docs/README.md\`. For a shorter index, see [llms.txt](${new URL("/llms.txt", site).href}).`,
  ];
  for (const item of readingOrder) {
    const md = siteMarkdown(pageAt(item.path), site);
    parts.push(`<!-- ${new URL(markdownUrl(item.path), site).href} -->\n\n${md.trim()}`);
  }
  return new Response(`${parts.join("\n\n---\n\n")}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
