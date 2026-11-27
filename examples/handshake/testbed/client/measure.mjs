/**
 * One scenario, inside the client container: the app's measurement in Chromium, then a reference measurement over the
 * same shaped path. Prints one JSON object.
 *
 * The reference is what a careful tool would report: a 10 s transfer per direction on two connections (as the app
 * uses), rated over its last 8 s (after TCP's ramp-up), counted where the bytes arrive, with latency probed on a
 * separate connection while it runs.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import https from "node:https";
import { chromium } from "playwright";

const SERVER = "10.231.2.10";
/** The HTTP/2 hosts' address (server/server.mjs). */
const EDGE = "10.231.2.11";
/** M-Lab's ndt7 server (the ndt service). */
const NDT = "10.231.2.12";
const HOST = "speed.cloudflare.com";
const HARNESS = "/lab/harness";
const RUN_MS = 10_000;
const SKIP_MS = 2_000;
const PROBE_GAP_MS = 100;

const scenario = JSON.parse(process.argv[2] ?? "{}");

// ── The app, in Chromium ────────────────────────────────────────────────────────────────────────────────────────────

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

function serveHarness() {
  // Node's server ignores what the handler returns; the handler answers every request itself, failures too.
  // oxlint-disable-next-line typescript/no-misused-promises
  const server = createServer(async (req, res) => {
    const path =
      normalize(new URL(req.url, "http://x").pathname).replace(/^\/+/, "") || "index.html";
    try {
      const body = await readFile(join(HARNESS, path));
      res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  return new Promise((resolve) => server.listen(8080, "127.0.0.1", () => resolve(server)));
}

async function measureApp() {
  const harness = await serveHarness();
  const browser = await chromium.launch({
    args: [
      `--host-resolver-rules=MAP speed.cloudflare.com ${SERVER}, MAP cloudflare-dns.com ${EDGE}, MAP one.one.one.one ${EDGE}, MAP locate.measurementlab.net ${EDGE}, MAP *.measurement-lab.org ${NDT}`,
    ],
  });
  try {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:8080/");
    await page.waitForFunction(() => "lab" in window);
    return scenario.mode === "mlab"
      ? await page.evaluate(() => window.lab.world())
      : await page.evaluate(() => window.lab.run());
  } finally {
    await browser.close();
    harness.close();
  }
}

// ── The reference, in Node ──────────────────────────────────────────────────────────────────────────────────────────

const pingAgent = new https.Agent({ keepAlive: true, maxSockets: 1 });
const bulkAgent = new https.Agent({ keepAlive: false });

function call(path, { method = "GET", agent = pingAgent, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: SERVER,
        servername: HOST,
        port: 443,
        path,
        method,
        agent,
        rejectUnauthorized: false,
        headers: { host: HOST },
      },
      resolve,
    );
    req.on("error", reject);
    if (body) body(req);
    else req.end();
  });
}

async function ping() {
  const started = performance.now();
  const res = await call(`/__down?bytes=0&r=${Math.random()}`);
  res.resume();
  await new Promise((resolve) => res.on("end", resolve));
  return performance.now() - started;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const median = (xs) => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Probes on their own connection while `work` runs, keeping those taken after the ramp-up. */
async function underLoad(work) {
  const samples = [];
  let done = false;
  const started = performance.now();
  const prober = (async () => {
    while (!done) {
      const sample = await ping().catch(() => undefined);
      if (sample !== undefined && !done && performance.now() - started >= SKIP_MS)
        samples.push(sample);
      await sleep(PROBE_GAP_MS);
    }
  })();
  try {
    return { result: await work(), loaded: samples };
  } finally {
    done = true;
    await prober;
  }
}

/** Bytes needed to keep a transfer running for RUN_MS at `mbit`, with headroom. */
const plenty = (mbit) =>
  Math.min(4_000_000_000, Math.ceil(((mbit * 1e6) / 8) * (RUN_MS / 1000) * 2));

/** Connections per direction, as the test being checked uses: two for the main test, one for M-Lab's. */
const FLOWS = scenario.mode === "mlab" ? 1 : 2;

/** Runs `flow` on FLOWS connections at once and adds their rates; undefined if any has none. */
async function together(flow) {
  const rates = await Promise.all(Array.from({ length: FLOWS }, flow));
  return rates.some((r) => r === undefined) ? undefined : rates.reduce((a, b) => a + b, 0);
}

function referenceDown(mbit) {
  return underLoad(() => together(() => downFlow(mbit)));
}

async function downFlow(mbit) {
  {
    const res = await call(`/__down?bytes=${plenty(mbit)}`, { agent: bulkAgent });
    let first;
    let steady = 0;
    let steadyFrom;
    return new Promise((resolve) => {
      res.on("data", (chunk) => {
        const now = performance.now();
        first ??= now;
        if (now - first >= SKIP_MS) {
          steadyFrom ??= now;
          steady += chunk.length;
        }
        if (now - first >= RUN_MS) {
          res.destroy();
          resolve(
            steadyFrom === undefined ? undefined : (steady * 8) / ((now - steadyFrom) * 1000),
          );
        }
      });
      res.on("end", () => resolve(undefined));
    });
  }
}

function referenceUp() {
  return underLoad(() => together(upFlow));
}

async function upFlow() {
  const chunk = Buffer.alloc(64 * 1024);
  {
    const res = await call(`/__up?skip=${SKIP_MS}`, {
      method: "PUT",
      agent: bulkAgent,
      body: (req) => {
        const until = performance.now() + RUN_MS;
        const pump = () => {
          while (performance.now() < until)
            if (!req.write(chunk)) return void req.once("drain", pump);
          req.end();
        };
        pump();
      },
    });
    let text = "";
    for await (const part of res) text += part;
    const { steadyBytes, steadyMs } = JSON.parse(text);
    return steadyMs > 0 ? (steadyBytes * 8) / (steadyMs * 1000) : undefined;
  }
}

async function measureReference() {
  await ping(); // Open the probe connection; its handshake isn't a sample.
  const idle = [];
  for (let i = 0; i < 20; i++) {
    idle.push(await ping());
    await sleep(50);
  }
  const down = await referenceDown(scenario.down);
  const up = await referenceUp();
  const idleMedian = median(idle);
  const loaded = (samples) => {
    const m = median(samples);
    return {
      median: m,
      count: samples.length,
      added: m === undefined ? undefined : m - idleMedian,
    };
  };
  return {
    download: down.result,
    upload: up.result,
    idle: { median: idleMedian, count: idle.length },
    loadedDown: loaded(down.loaded),
    loadedUp: loaded(up.loaded),
  };
}

const app = await measureApp();
const reference = await measureReference();
process.stdout.write(JSON.stringify({ app, reference }));
