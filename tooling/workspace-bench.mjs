// pnpm build:packages && node tooling/workspace-bench.mjs [path/to/dist]
// One JSON line per fresh Chromium page. CPU fields are CDP TaskDuration deltas
// in ms, not FPS. Heap deltas are bytes after forced GC, relative to the loaded page.
import { chromium } from "@playwright/test";
import { build } from "vite-plus";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const dist = resolve(process.argv[2] ?? "packages/jali/dist");
const [bundle] = await build({
  configFile: false,
  logLevel: "error",
  mode: "production",
  define: { "process.env.NODE_ENV": '"production"' },
  resolve: {
    alias: {
      "jali-layout/base.css": dist + "/base.css",
      "jali-layout/react": dist + "/react.js",
      "jali-layout": dist + "/index.js",
    },
  },
  build: {
    write: false,
    lib: { entry: resolve("tooling/size/workspace.tsx"), formats: ["iife"], name: "Workspace" },
  },
});
const browser = await chromium.launch();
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
  for (const file of bundle.output)
    if (file.type === "chunk") await page.addScriptTag({ content: file.code });
    else if (file.fileName.endsWith(".css")) await page.addStyleTag({ content: file.source });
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
try {
  for (const count of (process.env.COUNTS ?? "10,50,100,500").split(",").map(Number))
    for (const fold of [false, true]) await measure(count, fold);
} finally {
  await browser.close();
}
