// pnpm build:packages && node tooling/workspace-bench.mjs [path/to/dist]
// Default mode: one JSON line per fresh Chromium page (tab stack / folding row).
// Grid-64 mode (#221): node tooling/workspace-bench.mjs --grid64 [--runs 3] [--profile] [path/to/dist]
// CPU fields are CDP TaskDuration deltas in ms, not FPS. Heap deltas are bytes after forced GC.
import { chromium } from "@playwright/test";
import { build } from "vite-plus";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import assert from "node:assert/strict";

const { values: cli, positionals } = parseArgs({
  options: {
    grid64: { type: "boolean", default: false },
    runs: { type: "string", default: "3" },
    profile: { type: "boolean", default: false },
    channel: { type: "string" },
  },
  allowPositionals: true,
});

const dist = resolve(positionals[0] ?? "packages/jali/dist");

async function buildBundle(entry, name) {
  const [bundle] = await build({
    configFile: false,
    logLevel: "error",
    mode: "production",
    define: { "process.env.NODE_ENV": '"production"' },
    resolve: {
      alias: {
        "jali-layout/styles.css": dist + "/styles.css",
        "jali-layout/base.css": dist + "/base.css",
        "jali-layout/features": dist + "/features.js",
        "jali-layout/react": dist + "/react.js",
        "jali-layout": dist + "/index.js",
      },
    },
    build: {
      write: false,
      lib: { entry: resolve(entry), formats: ["iife"], name },
    },
  });
  return bundle;
}

function medianOf(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const round1 = (n) => Math.round(n * 10) / 10;

async function injectBundle(page, bundle) {
  for (const file of bundle.output) {
    if (file.type === "chunk") await page.addScriptTag({ content: file.code });
    else if (file.fileName.endsWith(".css")) await page.addStyleTag({ content: file.source });
  }
}

async function launchBrowser() {
  if (cli.channel) return chromium.launch({ channel: cli.channel });
  try {
    return await chromium.launch({ channel: "chrome" });
  } catch {
    return chromium.launch();
  }
}

// ---------- default tab-stack / folding-row mode ----------

async function runDefaultBench(browser) {
  const bundle = await buildBundle("tooling/size/workspace.tsx", "Workspace");
  const steps = 12;

  async function setup() {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 800 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const cdp = await page.context().newCDPSession(page);
    await page.setContent('<!doctype html><div id="root" style="width:1400px;height:760px"></div>');
    await injectBundle(page, bundle);
    // Load Playwright's selector helpers before taking the first heap reading.
    await page.getByRole("separator").count();
    await page.evaluate(() => {
      window.tick = () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))),
        );
    });
    const heap = async () => {
      await cdp.send("HeapProfiler.collectGarbage");
      return (await cdp.send("Runtime.getHeapUsage")).usedSize;
    };
    await cdp.send("Performance.enable");
    const metrics = async () =>
      Object.fromEntries(
        (await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]),
      );
    return { page, metrics, heap, errors };
  }

  async function mount(page, count, fold) {
    const elapsed = await page.evaluate(
      async ({ count, fold }) => {
        const start = performance.now();
        window.app = window.mount(count, fold);
        await window.tick();
        return (await window.tick()) - start;
      },
      { count, fold },
    );
    assert.equal(await page.locator("[data-note]").count(), count);
    return elapsed;
  }

  async function dispose(page) {
    await page.evaluate(async () => {
      window.app.dispose();
      window.app = null;
      await window.tick();
    });
    assert.equal(await page.locator("[data-note]").count(), 0);
  }

  async function drag(page) {
    const divider = page.getByRole("separator").first();
    const box = await divider.boundingBox({ timeout: 3000 });
    assert(box);
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    const label = await divider.getAttribute("aria-valuetext");
    const initial = await divider.getAttribute("aria-valuenow");
    const sign = Number(initial) > 50 ? -1 : 1;
    await page.mouse.down();
    const times = [];
    for (let i = 1; i <= steps; i++) {
      const start = performance.now();
      await page.mouse.move(x + sign * i * 3, y);
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => r(document.body.offsetWidth))),
      );
      times.push(performance.now() - start);
    }
    await page.mouse.up();
    await page.evaluate(() => window.tick());
    assert.notEqual(await divider.getAttribute("aria-valuetext"), label);
    return times;
  }

  async function measure(count, fold) {
    const { page, metrics, heap, errors } = await setup();
    const base = await heap();
    const before = await metrics();
    const mountMs = await mount(page, count, fold);
    const mounted = await metrics();
    const live = await heap();
    const renders = await page.evaluate(() => window.app.renders());
    const startDrag = await metrics();
    const times = await drag(page);
    const dropped = await metrics();
    const result = await page.evaluate(async () => {
      const elements = document.querySelectorAll("*").length,
        buttons = document.querySelectorAll(".jali-pane-actions").length;
      const resize = [];
      for (const width of [1240, 1400, 1240, 1400]) {
        const start = performance.now();
        document.getElementById("root").style.width = width + "px";
        resize.push((await window.tick()) - start);
      }
      return { renders: window.app.renders(), elements, buttons, resize };
    });
    const resized = await metrics();
    await dispose(page);
    const after = [(await heap()) - base];
    // Compare repeated teardown on this page so one-time browser costs stay warm.
    for (let i = 1; i < Number(process.env.CYCLES ?? 1); i++) {
      await mount(page, count, fold);
      await dispose(page);
      after.push((await heap()) - base);
    }
    assert.deepEqual(errors, []);
    assert.equal(result.renders, renders, "resizing re-rendered editor content");
    console.log(
      JSON.stringify({
        count,
        fold,
        mountMs,
        times,
        mountCPU: (mounted.TaskDuration - before.TaskDuration) * 1000,
        dragCPU: ((dropped.TaskDuration - startDrag.TaskDuration) * 1000) / steps,
        resizeCPU: ((resized.TaskDuration - dropped.TaskDuration) * 1000) / result.resize.length,
        ...result,
        rerenders: result.renders - renders,
        heap: live - base,
        after,
      }),
    );
    await page.close();
  }

  for (const count of (process.env.COUNTS ?? "10,50,100,500").split(",").map(Number))
    for (const fold of [false, true]) await measure(count, fold);
}

// ---------- 64-pane 8x8 grid mode (#221) ----------

async function readMetrics(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}

const metricDelta = (before, after, key) => (after[key] ?? 0) - (before[key] ?? 0);

function deltaMetrics(before, after) {
  const ms = (k) => round1(metricDelta(before, after, k) * 1000);
  return {
    taskMs: ms("TaskDuration"),
    scriptMs: ms("ScriptDuration"),
    layoutMs: ms("LayoutDuration"),
    recalcStyleMs: ms("RecalcStyleDuration"),
    layoutCount: metricDelta(before, after, "LayoutCount"),
    recalcStyleCount: metricDelta(before, after, "RecalcStyleCount"),
  };
}

async function waitTwoFrames(page) {
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
}

async function exerciseGridDrag(page) {
  const divider = page.locator('.jali-divider-row[role="separator"]').first();
  const box = await divider.boundingBox({ timeout: 5000 });
  assert(box, "expected first vertical divider");
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  for (let i = 1; i <= 60; i++) await page.mouse.move(startX + i * 5, startY);
  for (let i = 59; i >= 0; i--) await page.mouse.move(startX + i * 5, startY);
  await page.mouse.up();
  await page.waitForTimeout(300);

  const box2 = await divider.boundingBox({ timeout: 5000 });
  assert(box2, "expected first vertical divider after back-and-forth drag");
  const x2 = box2.x + box2.width / 2;
  const y2 = box2.y + box2.height / 2;
  await page.mouse.move(x2, y2);
  await page.mouse.down();
  await page.mouse.move(x2 + 100, y2, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
}

const inViewport = (box, w, h) =>
  box.x >= -1 && box.y >= -1 && box.x + box.w <= w + 2 && box.y + box.h <= h + 2;

const rectsOverlap = (a, b) =>
  a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1;

function assertNoOverlap(panes) {
  for (let i = 0; i < panes.length; i++)
    for (let j = i + 1; j < panes.length; j++)
      assert(!rectsOverlap(panes[i], panes[j]), `panes ${panes[i].id} and ${panes[j].id} overlap`);
}

function assertPaneRects(panes, expectedWidth, expectedHeight) {
  assert.equal(panes.length, 64, "expected 64 panes");
  for (const p of panes) {
    assert(p.w >= 119 && p.h >= 89, `pane ${p.id} too small: ${p.w}x${p.h}`);
    assert(inViewport(p, expectedWidth, expectedHeight), `pane ${p.id} out of bounds`);
  }
  assertNoOverlap(panes);
}

function assertDividerRects(dividers, expectedWidth, expectedHeight) {
  // 7 vertical column dividers + 8 * 7 = 56 horizontal dividers = 63 dividers.
  assert.equal(dividers.length, 63, "expected 63 dividers in 8x8 grid");
  for (const d of dividers) {
    assert(d.w > 0 && d.h > 0, `divider ${d.key} collapsed: ${d.w}x${d.h}`);
    assert(inViewport(d, expectedWidth, expectedHeight), `divider ${d.key} out of bounds`);
  }
}

async function verifyGridGeometry(page, expectedWidth, expectedHeight) {
  const info = await page.evaluate(() => {
    const boxOf = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const panes = [...document.querySelectorAll("[data-pane]")].map((el) => ({
      id: el.getAttribute("data-pane"),
      ...boxOf(el),
    }));
    const dividers = [...document.querySelectorAll('.jali-divider[role="separator"]')].map(
      (el) => ({
        key: el.getAttribute("data-divider"),
        ...boxOf(el),
      }),
    );
    return { panes, dividers };
  });
  assertPaneRects(info.panes, expectedWidth, expectedHeight);
  assertDividerRects(info.dividers, expectedWidth, expectedHeight);
  return info.panes[0].w;
}

const TRACE_NAMES = new Set([
  "RunTask",
  "FunctionCall",
  "EvaluateScript",
  "EventDispatch",
  "FireAnimationFrame",
  "UpdateLayoutTree",
  "RecalculateStyles",
  "Layout",
  "PrePaint",
  "Paint",
  "Layerize",
  "Commit",
  "CompositeLayers",
  "HitTest",
  "MinorGC",
  "MajorGC",
  "V8.GC_SCAVENGER",
  "ResizeObserver",
  "UpdateLayerTree",
  "RasterTask",
]);

const isTrackedSlice = (e) => e.ph === "X" && typeof e.dur === "number" && TRACE_NAMES.has(e.name);

function summarizeTrace(events) {
  const totals = new Map();
  const counts = new Map();
  for (const e of events.filter(isTrackedSlice)) {
    totals.set(e.name, (totals.get(e.name) ?? 0) + e.dur / 1000);
    counts.set(e.name, (counts.get(e.name) ?? 0) + 1);
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([name, ms]) => ({ name, ms: round1(ms), count: counts.get(name) }));
}

function frameLabel(node, id) {
  const cf = node?.callFrame;
  if (!cf) return `node#${id}`;
  return `${cf.functionName || "(anonymous)"}@${cf.url.slice(-24)}:${cf.lineNumber}:${cf.columnNumber}`;
}

function addSample(byName, nodes, id, dt) {
  const label = frameLabel(nodes.get(id), id);
  byName.set(label, (byName.get(label) ?? 0) + dt / 1000);
}

function summarizeCpuProfile(profile) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const byName = new Map();
  const samples = profile.samples;
  if (samples) {
    const deltas = profile.timeDeltas;
    for (let i = 0; i < samples.length; i++) addSample(byName, nodes, samples[i], deltas[i]);
  }
  return [...byName.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([fn, selfMs]) => ({ fn, selfMs: round1(selfMs) }));
}

async function openGridPage(browser, bundle) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.route("http://localhost/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="root"></div>',
    }),
  );
  await page.goto("http://localhost/");
  await injectBundle(page, bundle);
  return { page, errors };
}

async function startProfiler(cdp) {
  const traceEvents = [];
  cdp.on("Tracing.dataCollected", (d) => traceEvents.push(...d.value));
  const traceDone = new Promise((r) => cdp.once("Tracing.tracingComplete", r));
  await cdp.send("Tracing.start", {
    categories:
      "devtools.timeline,blink.user_timing,v8.execute,disabled-by-default-devtools.timeline",
  });
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.start");
  return async () => {
    const { profile: cpu } = await cdp.send("Profiler.stop");
    await cdp.send("Tracing.end");
    await traceDone;
    return { trace: summarizeTrace(traceEvents), cpuTop: summarizeCpuProfile(cpu) };
  };
}

async function resizeSequence(page) {
  let widthAt1280 = 0;
  for (const width of [1280, 1600, 1920, 1280, 1600, 1920]) {
    await page.setViewportSize({ width, height: 1080 });
    await waitTwoFrames(page);
    if (width === 1280 && widthAt1280 === 0) {
      widthAt1280 = await page.evaluate(
        () => document.querySelector("[data-pane]").getBoundingClientRect().width,
      );
    }
  }
  return widthAt1280;
}

async function runOneGrid64(browser, bundle, captureProfile) {
  const { page, errors } = await openGridPage(browser, bundle);

  // Step 1: Unthrottled cold startup at 1920x1080, wait for 64 panes + 2 rAFs.
  const startupMs = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const start = performance.now();
        window.app = window.mountGrid(8, 8);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => resolve(performance.now() - start)),
        );
      }),
  );
  assert.equal(await page.locator("[data-panel]").count(), 64);
  const rendersAfterMount = await page.evaluate(() => window.app.renders());
  const firstWidthAt1920 = await verifyGridGeometry(page, 1920, 1080);

  // Step 2: Enable CDP Performance metrics and 4x CPU throttling, exercise first vertical divider.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const beforeDrag = await readMetrics(cdp);
  await exerciseGridDrag(page);
  const drag = deltaMetrics(beforeDrag, await readMetrics(cdp));
  const firstWidthAfterDrag = await verifyGridGeometry(page, 1920, 1080);
  assert(
    firstWidthAfterDrag > firstWidthAt1920 + 50,
    `expected divider drag to widen col 1 (${firstWidthAt1920} -> ${firstWidthAfterDrag})`,
  );

  // Step 3: Optional trace + CPU profiler around the 6 viewport resizes.
  const stopProfile = captureProfile ? await startProfiler(cdp) : null;
  const beforeResize = await readMetrics(cdp);
  const widthAt1280 = await resizeSequence(page);
  const resize = deltaMetrics(beforeResize, await readMetrics(cdp));
  const profile = stopProfile ? await stopProfile() : undefined;

  const rendersAfterResize = await page.evaluate(() => window.app.renders());
  const finalWidthAt1920 = await verifyGridGeometry(page, 1920, 1080);
  assert(
    widthAt1280 < firstWidthAfterDrag - 30,
    `expected resize to 1280 to shrink col 1 (${firstWidthAfterDrag} -> ${widthAt1280})`,
  );
  assert(
    Math.abs(finalWidthAt1920 - firstWidthAfterDrag) < 3,
    `expected return to 1920 to restore col 1 (${firstWidthAfterDrag} vs ${finalWidthAt1920})`,
  );
  assert.equal(rendersAfterResize, rendersAfterMount, "resizing re-rendered pane content");
  assert.deepEqual(errors, [], `unexpected page errors: ${errors.join("; ")}`);

  await page.close();
  return {
    startupMs: round1(startupMs),
    drag,
    resize,
    rerenders: rendersAfterResize - rendersAfterMount,
    ...(profile ? { profile } : {}),
  };
}

async function runGrid64Bench(browser) {
  const runs = Math.max(1, Number(cli.runs));
  const bundle = await buildBundle("tooling/size/workspace-grid.tsx", "WorkspaceGrid");
  const results = [];
  for (let i = 0; i < runs; i++) {
    const r = await runOneGrid64(browser, bundle, cli.profile && i === runs - 1);
    results.push(r);
  }
  const summary = {
    mode: "grid64",
    chrome: browser.version(),
    runs,
    startupMs: {
      runs: results.map((r) => r.startupMs),
      median: round1(medianOf(results.map((r) => r.startupMs))),
    },
    dragTaskMs: {
      runs: results.map((r) => r.drag.taskMs),
      median: round1(medianOf(results.map((r) => r.drag.taskMs))),
    },
    dragScriptMs: {
      runs: results.map((r) => r.drag.scriptMs),
      median: round1(medianOf(results.map((r) => r.drag.scriptMs))),
    },
    resizeTaskMs: {
      runs: results.map((r) => r.resize.taskMs),
      median: round1(medianOf(results.map((r) => r.resize.taskMs))),
    },
    resizeBreakdownMedian: {
      scriptMs: round1(medianOf(results.map((r) => r.resize.scriptMs))),
      layoutMs: round1(medianOf(results.map((r) => r.resize.layoutMs))),
      recalcStyleMs: round1(medianOf(results.map((r) => r.resize.recalcStyleMs))),
      layoutCount: medianOf(results.map((r) => r.resize.layoutCount)),
      recalcStyleCount: medianOf(results.map((r) => r.resize.recalcStyleCount)),
    },
    ...(cli.profile ? { profile: results.at(-1).profile } : {}),
  };
  console.log(JSON.stringify(summary, null, 2));
}

const browser = await launchBrowser();
try {
  if (cli.grid64) await runGrid64Bench(browser);
  else await runDefaultBench(browser);
} finally {
  await browser.close();
}
