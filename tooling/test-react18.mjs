// Jali supports React 18.2 and up as well as 19. This checks the oldest: it copies HEAD into a throwaway worktree, pins
// react, react-dom and their types to 18 there, and typechecks and tests Jali's packages. The examples are apps, on
// this repository's React (19): one may use what only 19 has (`use` in own-icons). Run from the repo root:
//   pnpm test:react18
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// pnpm is a .cmd shim on Windows, which only a shell runs.
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
const top = process.cwd();
// A directory of its own per run, so two checks (two sessions, or verify beside a manual run) never share one.
const dir = join(".claude", "worktrees", `react18-check-${process.pid}`);
const root = join(top, dir);
let code = 0;
run("git", ["worktree", "add", "-q", "--detach", dir, "HEAD"], top);
try {
  const yaml = join(root, "pnpm-workspace.yaml");
  writeFileSync(
    yaml,
    readFileSync(yaml, "utf8").replace(
      "overrides:\n",
      'overrides:\n  react: 18.2.0\n  react-dom: 18.2.0\n  "@types/react": 18.2.79\n  "@types/react-dom": 18.2.25\n',
    ),
  );
  const tsconfig = join(root, "tsconfig.json");
  const config = JSON.parse(readFileSync(tsconfig, "utf8"));
  config.include = config.include.filter((p) => !p.startsWith("examples/"));
  writeFileSync(tsconfig, JSON.stringify(config));
  run("pnpm", ["install", "--no-frozen-lockfile", "--silent"], root);
  // The React @jali/react's tests run on (the root has none; above this checkout, Node would find another's).
  run(
    process.execPath,
    ["-e", 'console.log("React", require("react/package.json").version)'],
    join(root, "packages", "react"),
  );
  run("pnpm", ["exec", "tsc", "-b", "--noEmit"], root);
  run("pnpm", ["exec", "vp", "test", "run", "--project", "core", "--project", "react"], root);
} catch {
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
