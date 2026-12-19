#!/usr/bin/env node
/**
 * Exploratory UI testing with Bombadil: tooling/bombadil/jali.spec.ts drives each example app on a dev server of its
 * own for a while, at random, and checks Jali's layout properties in every state. On a Mac with Apple silicon or on
 * Linux, with Google Chrome (or Chromium) installed.
 *
 *   pnpm bombadil                                   # the six example apps, 10 minutes each
 *   pnpm bombadil trips netrunner --minutes 3
 *   pnpm bombadil minimal --minutes 1 --headed      # watch it
 *   pnpm bombadil lite                              # Jali Lite (Data Studio's lite.html), with its own spec
 *   pnpm bombadil agents compact vanilla            # the review desk (floats), CompactRoot, mountWorkspace
 *   pnpm bombadil trace test-results/bombadil/trips/trace.bin --state 120..125 --screenshots shots
 *
 * Options: `--minutes N` per app (10), `--headed` to show the browser, `--report-only` to exit 0 when properties were
 * violated (a run that couldn't start still fails), and `--matrix` to print the apps as JSON (CI's job matrix).
 * `trace` runs Bombadil's own trace viewer on a run's trace.
 *
 * Bombadil is fetched once into node_modules/.cache/bombadil and checked against npm's integrity for its version. Each
 * app's trace, log and dev server log go in test-results/bombadil/<app>/. Chrome is looked for where it is usually
 * installed; set CHROME to its path otherwise. It resolves only localhost, so the apps' outside services (Netrunner's
 * speed tests, Markets' feed) get no traffic. CI runs this on demand: .github/workflows/bombadil.yml.
 * CONTRIBUTING.md, "Exploratory testing", says how to read a run.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SPEC = join(ROOT, "tooling/bombadil/jali.spec.ts");
/** A target that isn't an example's main page: the example that serves it, the page, and its spec. */
const PAGES = {
  lite: {
    example: "data-studio",
    path: "lite.html",
    spec: join(ROOT, "tooling/bombadil/lite.spec.ts"),
  },
  agents: { example: "data-studio", path: "agents.html", spec: SPEC },
  compact: {
    example: "data-studio",
    path: "compact.html",
    spec: join(ROOT, "tooling/bombadil/panels.spec.ts"),
  },
  vanilla: {
    example: "data-studio",
    path: "vanilla.html",
    spec: join(ROOT, "tooling/bombadil/panels.spec.ts"),
  },
};
const OUT = join(ROOT, "test-results/bombadil");

const VERSION = "0.8.1";
/** npm's integrity for the version's tarball (`npm view @antithesishq/bombadil@0.8.1 dist.integrity`). */
const INTEGRITY =
  "sha512-Te7Xa2VfQiZI93yY7trWh76xOzUQZRjOGRGxY38c2lHax0Z0blaf+PQO/0yAEUApv9rGSG0SJKv7rtRxsUVXQg==";
const CACHE = join(ROOT, "node_modules/.cache/bombadil", VERSION);
/** The package's binaries: no Intel Mac and no Windows. */
const BINARY = {
  "darwin-arm64": "bombadil-darwin-arm64",
  "linux-x64": "bombadil-linux-x64",
  "linux-arm64": "bombadil-linux-arm64",
}[`${process.platform}-${process.arch}`];

/** What runs with no app named: the six example apps. The others run by name. */
const APPS = ["data-studio", "loan-review", "markets", "studio", "trips", "netrunner"];
const ALSO = ["minimal", "own-icons", ...Object.keys(PAGES)];

/** A synthetic chord isn't a real key press: some of its focus losses don't happen with real keys. */
const REPLAY_FIRST = new Set(["chordsKeepFocus"]);

if (process.argv[2] === "trace") await traceViewer();
const options = readOptions();
if (options.matrix) {
  console.log(JSON.stringify(options.apps));
  process.exit(0);
}

const bin = await bombadil();
typecheck();
const wrapper = chromeWrapper(findChrome());

// What is running (a dev server, Bombadil): stopped however this ends, so no server is left on its port.
let current;
process.on("exit", () => current?.stop());
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));

const results = [];
for (const app of options.apps) results.push(await explore(app));
process.exit(exitCode(results));

// ---------------------------------------------------------------- options

function fail(message) {
  console.error(`bombadil: ${message}`);
  process.exit(1);
}

async function traceViewer() {
  const run = spawnSync(await bombadil(), process.argv.slice(2), { stdio: "inherit" });
  process.exit(run.status ?? 1);
}

function readOptions() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      minutes: { type: "string", default: "10" },
      headed: { type: "boolean", default: false },
      "report-only": { type: "boolean", default: false },
      matrix: { type: "boolean", default: false },
    },
  });
  return {
    apps: appsFrom(positionals),
    minutes: minutesFrom(values.minutes),
    headed: values.headed,
    reportOnly: values["report-only"],
    matrix: values.matrix,
  };
}

/** The apps named, or the six. CI passes them as one string: "trips netrunner" or "trips,netrunner". */
function appsFrom(positionals) {
  const named = positionals.flatMap((p) => p.split(/[\s,]+/)).filter(Boolean);
  const unknown = named.filter((a) => !APPS.includes(a) && !ALSO.includes(a));
  if (unknown.length)
    fail(`no app named ${unknown.join(", ")}. The apps: ${[...APPS, ...ALSO].join(", ")}`);
  return named.length ? [...new Set(named)] : APPS;
}

function minutesFrom(text) {
  const minutes = Number(text);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120)
    fail(`--minutes is a whole number from 1 to 120, not ${text}`);
  return minutes;
}

/** A run that couldn't complete fails; a violated property fails unless --report-only. */
function exitCode(results) {
  if (results.some((r) => r.error)) return 1;
  if (results.some((r) => r.violations.size) && !options.reportOnly) return 1;
  return 0;
}

// ---------------------------------------------------------------- setup

/** The binary for this machine, fetched and unpacked once; the package's types linked for the spec. */
async function bombadil() {
  if (!BINARY)
    fail(
      `Bombadil ${VERSION} has binaries for macOS on Apple silicon and for Linux (x64, arm64), not for ` +
        `${process.platform}-${process.arch}. On Windows, run this in WSL.`,
    );
  const bin = join(CACHE, "package/binaries", BINARY);
  if (!existsSync(bin)) unpack(await download());
  linkTypes();
  return bin;
}

/** The version's tarball, checked against npm's integrity for it. */
async function download() {
  const registry = process.env.npm_config_registry || "https://registry.npmjs.org/";
  const url = `${registry.replace(/\/?$/, "/")}@antithesishq/bombadil/-/bombadil-${VERSION}.tgz`;
  console.log(`bombadil: fetching Bombadil ${VERSION} once (about 20 MB) from ${url}`);
  const res = await fetch(url).catch((e) => fail(`couldn't fetch ${url}: ${e.message}`));
  if (!res.ok) fail(`${url} answered ${res.status}`);
  const tgz = Buffer.from(await res.arrayBuffer());
  const got = `sha512-${createHash("sha512").update(tgz).digest("base64")}`;
  if (got !== INTEGRITY) fail(`the download's integrity is ${got}, not ${VERSION}'s ${INTEGRITY}`);
  return tgz;
}

/** Unpacked beside the cache and moved into place, so an interrupted fetch leaves nothing half there. */
function unpack(tgz) {
  const tmp = `${CACHE}.${process.pid}`;
  mkdirSync(tmp, { recursive: true });
  writeFileSync(join(tmp, "package.tgz"), tgz);
  const tar = spawnSync("tar", ["-xzf", "package.tgz"], { cwd: tmp, stdio: "inherit" });
  if (tar.status !== 0) fail("tar couldn't unpack the package");
  rmSync(join(tmp, "package.tgz"));
  if (existsSync(CACHE)) rmSync(tmp, { recursive: true, force: true });
  else renameSync(tmp, CACHE);
}

/** The spec's imports, for tsc and editors (Bombadil itself resolves them inside the binary). */
function linkTypes() {
  const link = join(ROOT, "tooling/bombadil/node_modules/@antithesishq/bombadil");
  rmSync(link, { force: true });
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(join(CACHE, "package"), link, "dir");
}

/** A spec that doesn't typecheck fails here, not minutes into a run. */
function typecheck() {
  const tsc = spawnSync(join(ROOT, "node_modules/.bin/tsc"), ["-p", "tooling/bombadil"], {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (tsc.status !== 0) fail("a spec in tooling/bombadil doesn't typecheck");
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const found = chromePlaces().find((p) => existsSync(p));
  return found ?? fail("no Google Chrome or Chromium found: set CHROME to its path");
}

/** Where Chrome usually is: the app on a Mac, the browser's command on the PATH elsewhere. */
function chromePlaces() {
  if (process.platform === "darwin")
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      join(homedir(), "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
    ];
  const dirs = (process.env.PATH ?? "").split(delimiter);
  return ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"].flatMap((name) =>
    dirs.map((dir) => join(dir, name)),
  );
}

/** Bombadil starts the browser at $CHROME: a script that starts Chrome resolving only localhost. */
function chromeWrapper(chrome) {
  mkdirSync(OUT, { recursive: true });
  const quote = (s) => `'${s.replaceAll("'", `'\\''`)}'`;
  const rules = "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1";
  const file = join(OUT, "chrome");
  writeFileSync(
    file,
    [
      "#!/bin/sh",
      "# Chrome for tooling/bombadil.mjs: any host but localhost fails to resolve.",
      `exec ${quote(chrome)} ${quote(rules)} "$@"`,
      "",
    ].join("\n"),
  );
  chmodSync(file, 0o755);
  return file;
}

// ---------------------------------------------------------------- a run

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

/** A child in its own process group, so stopping it stops what it started (Vite's workers, Chrome). */
function start(cmd, args, logFile, env = process.env) {
  const fd = openSync(logFile, "w");
  const child = spawn(cmd, args, { cwd: ROOT, env, detached: true, stdio: ["ignore", fd, fd] });
  closeSync(fd);
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code ?? 1)));
  return { exited, stop: () => stopGroup(child.pid) };
}

function stopGroup(pid) {
  // No pid: it never started.
  if (pid === undefined) return;
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    // Already gone.
  }
}

async function explore(app) {
  const dir = join(OUT, app);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const { example, path, spec } = PAGES[app] ?? { example: app, path: "", spec: SPEC };
  const url = `http://localhost:${await freePort()}/${path}`;
  console.log(`\nbombadil: ${app} for ${options.minutes} min on ${url}`);
  // The app's own dev server on a free port, strictly, as the e2e suites start theirs (e2e/fixtures/server.ts).
  const server = start(
    join(ROOT, "node_modules/.bin/vp"),
    ["dev", `examples/${example}`, "--port", new URL(url).port, "--strictPort"],
    join(dir, "server.log"),
  );
  current = server;
  const code = (await serving(url, server)) ? await runBombadil(app, dir, url, spec) : undefined;
  server.stop();
  await server.exited;
  current = undefined;
  return report(app, dir, code);
}

/** Whether the dev server answers within two minutes (it optimises dependencies on its first start). */
async function serving(url, server) {
  let gone = false;
  void server.exited.then(() => (gone = true));
  for (const end = Date.now() + 120_000; Date.now() < end && !gone; await sleep(500))
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      return true;
  return false;
}

/** Bombadil's exit code: 0 when every property held, 2 when one didn't, anything else when the run went wrong. */
async function runBombadil(app, dir, url, spec) {
  const log = join(dir, "log.txt");
  const run = start(bin, bombadilArgs(dir, url, spec), log, { ...process.env, CHROME: wrapper });
  const server = current;
  current = { stop: () => (run.stop(), server.stop()) };
  const tick = progress(app, log);
  const code = await run.exited;
  clearInterval(tick);
  return code;
}

function bombadilArgs(dir, url, spec) {
  const window = ["--width", "1440", "--height", "900"];
  const time = ["--time-limit", `${options.minutes}m`];
  const headless = options.headed ? [] : ["--headless"];
  return [
    "browser",
    "test",
    ...headless,
    ...time,
    ...window,
    "--output-path",
    join(dir, "trace.bin"),
    url,
    spec,
  ];
}

/** A line a minute, so a long run shows it is alive. */
function progress(app, log) {
  let elapsed = 0;
  return setInterval(() => {
    elapsed++;
    const n = [...violations(readFileSync(log, "utf8")).values()].reduce(
      (sum, v) => sum + v.count,
      0,
    );
    console.log(
      `bombadil: ${app} ${elapsed}/${options.minutes} min, ${n} violation${n === 1 ? "" : "s"} so far`,
    );
  }, 60_000);
}

// ---------------------------------------------------------------- what a run found

/** Each violated property: how many times, and when first (mm:ss from the start). */
function violations(text) {
  const seen = new Map();
  for (const m of text.matchAll(/^(\w+) was violated:[\s\S]*?however at (\d+:\d+\.\d+)/gm)) {
    const v = seen.get(m[1]) ?? { count: 0, first: m[2] };
    v.count++;
    seen.set(m[1], v);
  }
  return seen;
}

function report(app, dir, code) {
  const text = code === undefined ? "" : readFileSync(join(dir, "log.txt"), "utf8");
  const found = violations(text);
  const run = {
    app,
    error: problem(code, `test-results/bombadil/${app}`),
    // Each violation repeats the actions around it, so actions are counted by their time.
    actions: new Set(text.match(/^\d+:\d+\.\d+(?= (?!Waiting))/gm)).size,
    rows: [...found].sort(([, a], [, b]) => b.count - a.count),
    violations: found,
  };
  console.log(consoleLines(run).join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryLines(run).join("\n")}\n\n`);
  return run;
}

function problem(code, dir) {
  if (code === undefined) return `its dev server didn't answer (${dir}/server.log)`;
  if (code !== 0 && code !== 2) return `Bombadil exited with ${code} (${dir}/log.txt)`;
  return undefined;
}

function replayNote(name) {
  return REPLAY_FIRST.has(name) ? "  (replay with real keys first)" : "";
}

function consoleLines({ app, error, actions, rows }) {
  if (error) return [`bombadil: ${app}: ${error}`];
  if (!rows.length) return [`bombadil: ${app}: ${actions} actions, every property held`];
  return [
    `bombadil: ${app}: ${actions} actions, ${rows.length} ${rows.length === 1 ? "property" : "properties"} violated`,
    ...rows.map(
      ([name, v]) =>
        `  ${name.padEnd(28)} ${String(v.count).padStart(4)}  first at ${v.first}${replayNote(name)}`,
    ),
    `  test-results/bombadil/${app}/log.txt has each one, with the actions around it`,
  ];
}

/** The same in the job's summary, on GitHub Actions. */
function summaryLines({ app, error, actions, rows }) {
  const head = [`### ${app}`, ""];
  if (error) return [...head, `The run didn't complete: ${error}.`];
  if (!rows.length)
    return [...head, `${options.minutes} min, ${actions} actions: every property held.`];
  return [
    ...head,
    `${options.minutes} min, ${actions} actions.`,
    "",
    "| Property | Violations | First at |",
    "| --- | ---: | --- |",
    ...rows.map(([name, v]) => `| \`${name}\`${replayNote(name)} | ${v.count} | ${v.first} |`),
    "",
    `The log (each violation with the actions around it) and the trace are in the \`bombadil-${app}\` artifact. ` +
      "`pnpm bombadil trace trace.bin --state N --screenshots shots` shows a state. A `chordsKeepFocus` violation " +
      "comes from synthetic keydowns: replay it with real keys before believing it.",
  ];
}
