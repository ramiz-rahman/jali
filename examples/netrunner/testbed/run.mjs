#!/usr/bin/env node
/**
 * The connection test bed: runs the Connection pane's measurement over links with known speed, delay, loss and router
 * queue, beside a reference measurement over the same path, and reports how far apart they are.
 *
 *   node examples/netrunner/testbed/run.mjs                 every scenario
 *   node examples/netrunner/testbed/run.mjs cable lossy     the named ones
 *   node examples/netrunner/testbed/run.mjs --repeat 3      each scenario three times
 *
 * Needs Docker (OrbStack on macOS). The containers stay up between runs; `docker compose -f
 * examples/netrunner/testbed/compose.yaml down` removes them. Results go to testbed/results/.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { bufferGrade } from "../src/live/connection-model.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../../..");
const COMPOSE = ["compose", "-f", join(HERE, "compose.yaml")];

/**
 * Each link: download and upload in Mbps at the router, round trip in ms (split between the two ends), loss in percent
 * each way, and the router's queue: `tbf` with a queue of `queueMs` (a plain router, which bloats), or `cake` (smart
 * queue management, which doesn't).
 */
const SCENARIOS = [
  { id: "dsl", down: 20, up: 5, rtt: 30, queue: "tbf", queueMs: 50 },
  { id: "cable", down: 100, up: 20, rtt: 20, queue: "tbf", queueMs: 50 },
  { id: "fiber-500", down: 500, up: 500, rtt: 10, queue: "tbf", queueMs: 20 },
  { id: "gigabit", down: 1000, up: 1000, rtt: 5, queue: "tbf", queueMs: 10 },
  { id: "long-rtt", down: 50, up: 10, rtt: 150, queue: "tbf", queueMs: 50 },
  { id: "lossy", down: 50, up: 10, rtt: 40, loss: 1, queue: "tbf", queueMs: 50 },
  { id: "bloated", down: 50, up: 10, rtt: 20, queue: "tbf", queueMs: 300 },
  { id: "sqm", down: 50, up: 10, rtt: 20, queue: "cake" },
];

const args = process.argv.slice(2);
// --mlab checks the pane's M-Lab comparison (live/mlab.ts) against the lab's ndt server instead of the main test.
const mlabAt = args.indexOf("--mlab");
const mode = mlabAt >= 0 ? (args.splice(mlabAt, 1), "mlab") : "main";
const repeatAt = args.indexOf("--repeat");
const repeat = repeatAt >= 0 ? Math.max(1, Number(args.splice(repeatAt, 2)[1]) || 1) : 1;
const chosen = args.length ? SCENARIOS.filter((s) => args.includes(s.id)) : SCENARIOS;
if (args.length && chosen.length !== args.length) {
  const known = new Set(SCENARIOS.map((s) => s.id));
  console.error(`Unknown scenario: ${args.filter((a) => !known.has(a)).join(", ")}`);
  console.error(`Known: ${[...known].join(", ")}`);
  process.exit(1);
}

const docker = (...rest) => execFileSync("docker", rest, { encoding: "utf8" });
const exec = (service, script) => docker(...COMPOSE, "exec", "-T", service, "sh", "-c", script);

/** The interface a service uses to reach `peer`. */
const deviceTo = (service, peer) =>
  /\bdev (\S+)/.exec(exec(service, `ip -o route get ${peer}`))?.[1];

function setUp() {
  console.log("Building the test bed page…");
  execFileSync("pnpm", ["exec", "vp", "build", "--config", join(HERE, "harness/vite.config.ts")], {
    cwd: ROOT,
    stdio: ["ignore", "ignore", "inherit"],
  });
  console.log("Starting the containers…");
  execFileSync("docker", [...COMPOSE, "up", "-d", "--build", "--quiet-pull"], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  const devices = {
    routerLan: deviceTo("router", "10.231.1.10"),
    routerWan: deviceTo("router", "10.231.2.10"),
    client: deviceTo("client", "10.231.2.10"),
    server: deviceTo("server", "10.231.1.10"),
  };
  // Offloads let the kernel pass 64 KB super-packets, which a shaper meters in lumps. Off, it sees real packets.
  for (const [service, devs] of [
    ["router", [devices.routerLan, devices.routerWan]],
    ["client", [devices.client]],
    ["server", [devices.server]],
  ])
    for (const dev of devs)
      exec(service, `ethtool -K ${dev} tso off gso off gro off >/dev/null 2>&1 || true`);
  return devices;
}

function queue(mbit, s) {
  if (s.queue === "cake") return `cake bandwidth ${mbit}mbit besteffort`;
  // Burst: 4 ms of the rate, at least ten packets, so the bucket isn't the limit at high rates.
  const burst = Math.max(15_140, Math.ceil(((mbit * 1e6) / 8) * 0.004));
  return `tbf rate ${mbit}mbit burst ${burst} latency ${s.queueMs}ms`;
}

function edge(s) {
  const parts = [];
  if (s.rtt > 0) parts.push(`delay ${s.rtt / 2}ms`);
  if (s.loss) parts.push(`loss ${s.loss}%`);
  return parts.length ? `netem ${parts.join(" ")} limit 1000000` : undefined;
}

function shape(devices, s) {
  const set = (service, dev, qdisc) =>
    exec(
      service,
      `tc qdisc del dev ${dev} root 2>/dev/null; ${qdisc ? `tc qdisc add dev ${dev} root ${qdisc}` : "true"}`,
    );
  set("router", devices.routerLan, queue(s.down, s));
  set("router", devices.routerWan, queue(s.up, s));
  set("client", devices.client, edge(s));
  set("server", devices.server, edge(s));
}

/** Removes every shaper, so the containers are left as a plain network. */
function clear(devices) {
  exec(
    "router",
    `tc qdisc del dev ${devices.routerLan} root 2>/dev/null; tc qdisc del dev ${devices.routerWan} root 2>/dev/null; true`,
  );
  exec("client", `tc qdisc del dev ${devices.client} root 2>/dev/null; true`);
  exec("server", `tc qdisc del dev ${devices.server} root 2>/dev/null; true`);
}

function measure(s) {
  const result = spawnSync(
    "docker",
    [...COMPOSE, "exec", "-T", "client", "node", "measure.mjs", JSON.stringify(s)],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (result.status !== 0) throw new Error(`${s.id}: ${result.stderr.trim() || "measure failed"}`);
  return JSON.parse(result.stdout);
}

// ── Report ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const f = (n, digits = 0) =>
  n === undefined || n === null || Number.isNaN(n) ? "–" : n.toFixed(digits);
const pct = (app, ref) => (app === undefined || !ref ? "–" : `${Math.round((app / ref) * 100)}%`);
const grade = (added) => (added === undefined ? "–" : bufferGrade(added));
const worst = (a, b) => (a === undefined || b === undefined ? undefined : Math.max(a, b));
const link = (s) =>
  `${s.down}/${s.up} Mbps, ${s.rtt} ms${s.loss ? `, ${s.loss}% loss` : ""}, ${s.queue === "cake" ? "cake" : `${s.queueMs} ms queue`}`;

/** The M-Lab comparison's table: rates against a one-connection reference, and the round trip the server saw. */
function mlabTable(rows) {
  const head = [
    "Scenario",
    "Link",
    "Down ref",
    "Down M-Lab",
    "M-Lab/ref",
    "Up ref",
    "Up M-Lab",
    "M-Lab/ref",
    "RTT set",
    "RTT seen",
  ];
  const lines = rows.map(({ s, app, reference: r }) => [
    s.id,
    link(s),
    f(r.download, 1),
    f(app.download, 1),
    pct(app.download, r.download),
    f(r.upload, 1),
    f(app.upload, 1),
    pct(app.upload, r.upload),
    f(s.rtt),
    f(app.rtt, 1),
  ]);
  return [head, head.map(() => "---"), ...lines]
    .map((cells) => `| ${cells.join(" | ")} |`)
    .join("\n");
}

function table(rows) {
  if (mode === "mlab") return mlabTable(rows);
  const head = [
    "Scenario",
    "Link",
    "Down ref",
    "Down app",
    "App/ref",
    "Up ref",
    "Up app",
    "App/ref",
    "Idle ref",
    "Idle app",
    "+Loaded ref",
    "+Loaded app",
    "Grade ref",
    "Grade app",
  ];
  const lines = rows.map(({ s, app, reference: r }) => {
    const refWorst = worst(r.loadedDown.added, r.loadedUp.added);
    return [
      s.id,
      link(s),
      f(r.download, 1),
      f(app.download, 1),
      pct(app.download, r.download),
      f(r.upload, 1),
      f(app.upload, 1),
      pct(app.upload, r.upload),
      f(r.idle.median, 1),
      f(app.idle?.median, 1),
      f(refWorst),
      f(app.worst),
      grade(refWorst),
      app.grade ?? "–",
    ];
  });
  return [head, head.map(() => "---"), ...lines]
    .map((cells) => `| ${cells.join(" | ")} |`)
    .join("\n");
}

const devices = setUp();
const rows = [];
for (const s of chosen)
  for (let i = 0; i < repeat; i++) {
    process.stdout.write(`${s.id}${repeat > 1 ? ` #${i + 1}` : ""}: ${link(s)} … `);
    shape(devices, s);
    const { app, reference } = measure({ ...s, mode });
    rows.push({ s, app, reference });
    console.log(
      `app ${f(app.download)}/${f(app.upload)} Mbps, reference ${f(reference.download)}/${f(reference.upload)} Mbps`,
    );
    for (const error of app.errors ?? []) console.log(`  app error: ${error}`);
  }
clear(devices);

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const out = join(HERE, "results");
mkdirSync(out, { recursive: true });
const report = [
  `# Connection test bed, ${new Date().toLocaleString()}`,
  "",
  mode === "mlab"
    ? "Mbps and ms. Ref: 10 s per direction on one connection (as ndt7 uses), rated over the last 8 s."
    : "Mbps and ms. Ref: 10 s per direction on two connections, rated over the last 8 s, latency probed on a separate connection.",
  mode === "mlab"
    ? "M-Lab: the pane's M-Lab comparison (src/live/mlab.ts) against the lab's ndt server (M-Lab's own ndt-server)."
    : "App: the Connection pane's run (src/live/connection.ts), as the pane reports it.",
  "+Loaded: the worse direction's loaded median minus idle median. Grades use the pane's scale.",
  "",
  table(rows),
  "",
].join("\n");
writeFileSync(join(out, `${stamp}.md`), report);
writeFileSync(join(out, `${stamp}.json`), JSON.stringify(rows, null, 2));
console.log(
  `\n${table(rows)}\n\nWrote ${relative(process.cwd(), join(out, `${stamp}.md`))} and .json`,
);
