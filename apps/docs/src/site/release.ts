import { REPO_URL } from "./config";
import { version } from "../../../../tooling/released-api.json";

// The release tag contains the same Markdown files as the published package.
const indexOnly = new Set(["/", "/learn/docks", "/guides/tasks"]);
export function releaseGuide(path: string) {
  const index = indexOnly.has(path) || path.startsWith("/compare/") || path.startsWith("/recipes/");
  const file = index ? "/README" : path;
  return {
    href: `${REPO_URL}/blob/v${version}/packages/jali/docs${file}.md`,
    title: index ? `${version} docs index` : `View ${version} guide`,
  };
}
