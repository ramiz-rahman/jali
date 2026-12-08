// Writes dist/styles.css (or <out>/…), dist/base.css (core panes/tabs/dividers only), optional per-feature sheets
// (dialogs.css, shelf.css, page.css, popout.css), dist/theme.css and dist/tailwind.css.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src/styles");
// Into dist/, or the folder given (packages/jali writes its own copy).
const out = process.argv[2] ? resolve(process.argv[2]) : join(root, "dist");
mkdirSync(out, { recursive: true });

const inline = (file) =>
  readFileSync(join(src, file), "utf8").replace(/^@import "\.\/([\w.-]+\.css)";\s*$/gm, (_, f) =>
    inline(f).trim(),
  );

writeFileSync(join(out, "styles.css"), inline("index.css"));
writeFileSync(join(out, "base.css"), inline("base.css"));
for (const file of ["dialogs.css", "shelf.css", "page.css", "popout.css", "docks.css"])
  writeFileSync(join(out, file), readFileSync(join(src, file), "utf8"));
writeFileSync(join(out, "theme.css"), readFileSync(join(src, "jali-theme.css"), "utf8"));
writeFileSync(join(out, "tailwind.css"), readFileSync(join(src, "jali-tailwind.css"), "utf8"));
console.log(
  "css: styles.css, base.css, dialogs.css, shelf.css, page.css, popout.css, docks.css, theme.css, tailwind.css",
);
