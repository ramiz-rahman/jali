// Run with the unpacked npm tarball after a release, then format released-api.json.
import { readFileSync, writeFileSync } from "node:fs";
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
    if (node.type !== "ExportNamedDeclaration") continue;
    for (const spec of node.specifiers) names.add(spec.exported.name);
    const decl = node.declaration;
    if (decl?.id) names.add(decl.id.name);
    for (const binding of decl?.declarations ?? []) names.add(binding.id.name);
  }
  return [...names].sort();
}
const entries = Object.fromEntries(
  Object.entries(pkg.exports).map(([key, value]) => [
    pkg.name + key.slice(1),
    value.types ? exportsOf(value.types) : [],
  ]),
);
writeFileSync(
  new URL("./released-api.json", import.meta.url),
  JSON.stringify({ version: pkg.version, entries }, null, 2) + "\n",
);
