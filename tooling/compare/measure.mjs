// Run from tooling/compare after npm ci --ignore-scripts. Chrome must be installed.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import pkg from "./package.json" with { type: "json" };

const { dependencies } = pkg;
const read = (file) =>
  readFileSync(
    file === "app.css" ? "../../apps/docs/src/samples/recipes/app.css" : "samples/" + file,
    "utf8",
  );
const names = {
  jali: "jali-layout",
  dockview: "dockview-react",
  flexlayout: "flexlayout-react",
  "golden-layout": "golden-layout",
  "react-mosaic": "react-mosaic-component",
  "react-resizable-panels": "react-resizable-panels",
};
const widths = [1000, 1280, 1440, 1000, 1280, 1440];
const trials = 7;
const browser = await chromium.launch({ channel: "chrome" });
const data = {
  node: process.version,
  os: process.platform,
  cpu: cpus()[0].model,
  chrome: browser.version(),
  dependencies,
  widths,
  trials,
  results: [],
};
const bundles = new Map();
try {
  for (const id of ["base", ...Object.keys(names)]) {
    const bundle = await build({
      stdin: { contents: read(id + ".jsx"), loader: "jsx", resolveDir: process.cwd() },
      loader: { ".png": "dataurl", ".svg": "dataurl" },
      jsx: "automatic",
      bundle: true,
      minify: true,
      write: false,
      outfile: "app.js",
      define: { "process.env.NODE_ENV": '"production"' },
      legalComments: "none",
    });
    const file = (ext) => bundle.outputFiles.find((f) => f.path.endsWith(ext))?.text;
    const js = file(".js");
    const css = file(".css") ?? "";
    const jsBytes = gzipSync(js, { level: 9 }).length;
    if (id === "base") {
      data.baselineJS = jsBytes;
      continue;
    }
    bundles.set(id, { js, css });
    data.results.push({
      id,
      package: names[id],
      version: dependencies[names[id]],
      jsBytes: jsBytes - data.baselineJS,
      cssBytes: css ? gzipSync(css, { level: 9 }).length : 0,
      resizeMs: [],
      elements: [],
    });
  }
  // Rotate the start library between rounds. Discard the first round.
  for (let round = 0; round <= trials; round++) {
    for (let i = 0; i < data.results.length; i++) {
      const row = data.results[(i + round) % data.results.length];
      const { js, css } = bundles.get(row.id);
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("http://localhost/", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<!doctype html><style>" + read("app.css") + '</style><div id="root"></div>',
        }),
      );
      await page.goto("http://localhost/");
      if (css) await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: js });
      const wait = () =>
        page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        );
      const verify = async () => {
        const boxes = await page.locator("textarea").evaluateAll((nodes) =>
          nodes
            .map((el) => ({
              name: el.getAttribute("aria-label"),
              ...el.getBoundingClientRect().toJSON(),
            }))
            .sort((a, b) => a.x - b.x),
        );
        assert.deepEqual(
          boxes.map((b) => b.name),
          ["Draft", "Review"],
          row.id + JSON.stringify(errors),
        );
        assert.ok(
          boxes.every((b) => b.width > 200 && b.height > 200) &&
            boxes[0].right <= boxes[1].left + 1,
          row.id + JSON.stringify(boxes),
        );
      };
      await page.waitForTimeout(350);
      await verify();
      if (round === 0) {
        const widthsOfNotes = () =>
          page
            .locator("textarea")
            .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().width));
        const wide = await widthsOfNotes();
        await page.setViewportSize({ width: 1000, height: 900 });
        await page.waitForTimeout(350);
        await verify();
        const narrow = await widthsOfNotes();
        assert.ok(
          narrow.every((w, index) => w < wide[index] - 50),
          row.id + " did not resize",
        );
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(350);
      }
      const session = await page.context().newCDPSession(page);
      await session.send("Performance.enable");
      const duration = async () =>
        (await session.send("Performance.getMetrics")).metrics.find(
          (m) => m.name === "TaskDuration",
        ).value;
      const elements = await page.locator("#root *").count();
      const start = await duration();
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await wait();
      }
      const ms = Math.round(((await duration()) - start) * 10000) / 10;
      await verify();
      assert.deepEqual(errors, []);
      await page.close();
      if (round > 0) {
        row.resizeMs.push(ms);
        row.elements.push(elements);
      }
      console.log(round, row.id, ms, elements);
    }
  }
  writeFileSync("results.json", JSON.stringify(data, null, 2) + "\n");
} finally {
  await browser.close();
}
