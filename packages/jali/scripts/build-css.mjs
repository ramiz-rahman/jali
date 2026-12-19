import { copyFileSync } from "node:fs";
// Writes dist/styles.css, dist/base.css, the optional per-feature sheets (dialogs.css, shelf.css, page.css, popout.css),
// dist/theme.css and dist/tailwind.css from packages/react's styles (its own build script).
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync(process.execPath, [join(root, "../react/scripts/build-css.mjs"), join(root, "dist")], {
  stdio: "inherit",
});
copyFileSync(join(root, "src/floats.css"), join(root, "dist/floats.css"));
copyFileSync(join(root, "src/lite.css"), join(root, "dist/lite.css"));
copyFileSync(join(root, "src/compact.css"), join(root, "dist/compact.css"));
