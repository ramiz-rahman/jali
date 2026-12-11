#!/usr/bin/env node
/**
 * Mutation testing on @jali/core's changed lines: fallow changes each line of packages/core/src that differs from the
 * base in small ways (a `<` for a `<=`, an `||` for an `&&`) and runs core's tests on each change. A change no test
 * fails on survives, and shows what the tests don't check. Only core's lines: its tests are the ones that run.
 *
 *   pnpm mutation:core                     # against origin/master
 *   pnpm mutation:core origin/master --time-budget 10m
 *
 * Anything after the base goes to `fallow mutation` (`--format markdown`, `--min-score 80`, `--max-mutants 50`, …).
 * CI runs it on pull requests that change core (.github/workflows/ci.yml, "mutation (core)").
 */
import { execFileSync, spawnSync } from "node:child_process";

const [base = "origin/master", ...rest] = process.argv.slice(2);
const diff = execFileSync("git", ["diff", `${base}...HEAD`, "--", "packages/core/src"], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
if (!diff.trim()) {
  console.log(`mutation: packages/core/src is unchanged since ${base}`);
  process.exit(0);
}
const run = spawnSync(
  "pnpm",
  [
    "exec",
    "fallow",
    "mutation",
    "--diff-stdin",
    "--runner-config",
    "packages/core/vitest.config.ts",
    // The most telling change on each line (relational, condition, arithmetic and logical operators first).
    "--mutants-per-line",
    "1",
    // The dry run is a baseline of every test file the diff reaches, under the watchdog of runner setup (2m by
    // default). A change across the fit and the actions reaches most of core's tests (130 files, about 2m on CI), so
    // the watchdog ended the run before any mutant; a run that sets its own keeps it.
    ...(rest.some((a) => a.startsWith("--setup-timeout")) ? [] : ["--setup-timeout", "5m"]),
    ...rest,
  ],
  { input: diff, stdio: ["pipe", "inherit", "inherit"] },
);
process.exit(run.status ?? 1);
