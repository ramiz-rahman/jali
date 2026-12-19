import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import data from "../src/compare/results.json" with { type: "json" };

test("the chart switches metrics by keyboard and keeps the complete table accessible", async ({
  page,
}) => {
  await page.goto("/compare/benchmarks");
  await page.getByRole("tab", { name: "Download" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tabpanel")).toContainText("main-thread");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tabpanel")).toContainText("elements inside");
  await expect(page.getByRole("rowheader")).toHaveCount(data.results.length);
  const audit = await new AxeBuilder({ page }).include(".article").analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
});

test("the published samples agree with HTML and Markdown on each comparison", async ({
  request,
}) => {
  const raw = await request.get("/layout-benchmark.json");
  expect(await raw.json()).toEqual(data);
  for (const result of data.results) {
    const path = result.id === "jali" ? "/compare/benchmarks" : "/compare/" + result.id;
    const size = ((result.jsBytes + result.cssBytes) / 1024).toFixed(1);
    const median = result.resizeMs
      .toSorted((a, b) => a - b)
      .at(Math.floor(data.trials / 2))!
      .toFixed(1);
    expect(result.resizeMs).toHaveLength(data.trials);
    for (const suffix of ["", ".md"]) {
      const response = await request.get(path + suffix);
      expect(response.ok()).toBe(true);
      const text = await response.text();
      expect(text).toContain(result.package + " " + result.version);
      expect(text).toContain(size);
      expect(text).toContain(median);
    }
  }
});

test("OAI-SearchBot can crawl the docs and find the sitemap", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots.split("\n\n")).toContain("User-agent: OAI-SearchBot\nAllow: /");
  expect(robots).toMatch(/Sitemap: https?:\/\/[^\s]+\/sitemap-index.xml/);
});
