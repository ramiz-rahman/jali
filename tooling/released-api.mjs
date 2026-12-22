// Run with the unpacked npm tarball after a release, then format released-api.json.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "vite-plus";

const dir = process.argv[2];
if (!dir) throw new Error("Pass the unpacked jali-layout package directory");
const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
function exportsOf(path) {
  const names = new Set();
  const code = readFileSync(join(dir, path), "utf8");
  const { program, errors } = parseSync("package.d.ts", code);
  if (errors.length) throw new Error(errors[0].message);
  for (const node of program.body) {
    if (node.type === "ExportNamedDeclaration") addExports(names, node);
  }
  return [...names].sort();
}
function addExports(names, node) {
  node.specifiers.forEach((spec) => names.add(spec.exported.name));
  const decl = node.declaration;
  if (!decl) return;
  if (decl.id) names.add(decl.id.name);
  if (decl.type === "VariableDeclaration")
    decl.declarations.forEach((binding) => names.add(binding.id.name));
}
const entries = Object.fromEntries(
  Object.entries(pkg.exports).map(([key, value]) => [
    pkg.name + key.slice(1),
    value.types ? exportsOf(value.types) : [],
  ]),
);
// New pages on master should link to the release index until their guide ships.
const guides = readdirSync(join(dir, "docs"), { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".md") && file !== "README.md")
  .map((file) => "/" + file.replaceAll("\\", "/").slice(0, -3))
  .sort();
writeFileSync(
  new URL("./released-api.json", import.meta.url),
  JSON.stringify({ version: pkg.version, guides, entries }, null, 2) + "\n",
);
