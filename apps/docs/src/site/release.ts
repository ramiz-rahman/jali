import { REPO_URL } from "./config";
import { guides, version } from "../../../../tooling/released-api.json";

// The release tag contains the same Markdown files as the published package.
const released = new Set(guides);
export function releaseGuide(path: string) {
  const index = !released.has(path);
  const file = index ? "/README" : path;
  return {
    href: `${REPO_URL}/blob/v${version}/packages/jali/docs${file}.md`,
    title: index ? `${version} docs index` : `View ${version} guide`,
  };
}
