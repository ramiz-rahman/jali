// Snapshot of package.json exports and dist/*.d.ts in the npm tarball.
// Regenerate after publishing. The docs build itself needs no registry access.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseSync } from "vite-plus";
import release from "./released-api.json" with { type: "json" };

export function checkReleaseDocs(root, pages) {
  const samples = join(root, "apps/docs/src/samples/concepts/quickstart");
  for (const path of ["README.md", "packages/jali/README.md"]) {
    const readme = readFileSync(join(root, path), "utf8");
    for (const file of ["complete.tsx", "app.css"]) {
      if (!readme.includes(readFileSync(join(samples, file), "utf8").trim()))
        throw new Error(path + " differs from quickstart/" + file);
    }
  }
  pages.forEach(checkPage);
  checkImports(readFileSync(join(samples, "complete.tsx"), "utf8"), "quickstart", false);
}
const newer = (a, b) => a.localeCompare(b, "en", { numeric: true }) > 0;
function checkPage(page) {
  const text = readFileSync(page, "utf8");
  // "New in 0.4.0" on a page: true before the release and after it, so a release rewords nothing.
  const preview = [...text.matchAll(/New in (\d+\.\d+\.\d+)/gi)].some(([, v]) =>
    newer(v, release.version),
  );
  for (const [, body] of text.matchAll(
    /^[ \t]*```(?:ts|tsx|js|jsx)\b[^\n]*\n([\s\S]*?)^[ \t]*```/gm,
  ))
    checkImports(body, page, preview);
  for (const [, file] of text.matchAll(/from "([^"]+\.tsx?)\?raw"/g))
    checkImports(readFileSync(join(dirname(page), file), "utf8"), page, preview);
}
function checkImports(code, page, preview) {
  const imports = parseSync("sample.tsx", code).program.body.filter(
    (item) => item.type === "ImportDeclaration" && /^jali-layout(?:\/|$)/.test(item.source.value),
  );
  for (const item of imports) {
    const name = item.source.value;
    // A whole entry the release lacks. A new name in an entry it has is still an error.
    if (preview && !release.entries[name]) continue;
    checkEntry(item, name, page);
  }
}
function checkEntry(item, name, page) {
  const names = release.entries[name];
  if (!names) throw new Error(page + " imports " + name + " outside " + release.version);
  for (const spec of item.specifiers.filter((s) => s.type === "ImportSpecifier")) {
    if (!names.includes(spec.imported.name))
      throw new Error(page + " imports " + spec.imported.name + " outside " + release.version);
  }
}
