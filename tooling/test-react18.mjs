// Jali supports React 18.2 and up as well as 19. This checks the oldest: it copies HEAD into a throwaway worktree, pins
// react, react-dom and their types to 18 there, and typechecks and tests Jali's packages. The examples are apps, on
// this repository's React (19): one may use what only 19 has (`use` in own-icons). Run from the repo root:
//   pnpm test:react18
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

// pnpm is a .cmd shim on Windows, which only a shell runs.
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, {
    cwd,
    stdio: "inherit",
    shell: cmd === "pnpm" && process.platform === "win32",
  });
const top = process.cwd();
// A directory of its own per run, so two checks (two sessions, or verify beside a manual run) never share one.
const dir = join(".claude", "worktrees", `react18-check-${process.pid}`);
const root = join(top, dir);
let code = 0;
run("git", ["worktree", "add", "-q", "--detach", dir, "HEAD"], top);
try {
  const yaml = join(root, "pnpm-workspace.yaml");
  const workspace = readFileSync(yaml, "utf8").replaceAll("\r\n", "\n");
  if (!/^overrides:$/m.test(workspace)) throw new Error("Missing workspace overrides");
  writeFileSync(
    yaml,
    workspace.replace(
      /^overrides:$/m,
      'overrides:\n  react: 18.2.0\n  react-dom: 18.2.0\n  "@types/react": 18.2.79\n  "@types/react-dom": 18.2.25',
    ),
  );
  const tsconfig = join(root, "tsconfig.json");
  const config = JSON.parse(readFileSync(tsconfig, "utf8"));
  config.include = config.include.filter((p) => !p.startsWith("examples/"));
  writeFileSync(tsconfig, JSON.stringify(config));
  run("pnpm", ["install", "--no-frozen-lockfile", "--silent"], root);
  // The React @jali/react's tests run on (the root has none; above this checkout, Node would find another's).
  const fromTests = createRequire(join(root, "packages", "react", "package.json"));
  for (const name of ["react", "react-dom"]) {
    const { version } = fromTests(name + "/package.json");
    console.log(name, version);
    if (version !== "18.2.0") throw new Error("Expected " + name + " 18.2.0, got " + version);
  }
  run("pnpm", ["exec", "tsc", "-b", "--noEmit"], root);
  run("pnpm", ["exec", "vp", "test", "run", "--project", "core", "--project", "react"], root);
} catch (error) {
  console.error(error);
  code = 1;
} finally {
  // The worktree is unregistered, but git can fail to delete it (a file written as it goes, a .DS_Store); finish the
  // job, so the exit code is the tests' and nothing is left behind.
  try {
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: top, stdio: "ignore" });
  } catch {}
  rmSync(root, { recursive: true, force: true });
}
process.exit(code);
