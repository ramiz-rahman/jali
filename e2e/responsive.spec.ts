import { test, expect } from "./fixtures/app";

const SIZES = [
  { width: 1920, height: 1000 },
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
];

test("responsive: stress preset folds step by step and never scrolls sideways", async ({
  app,
  page,
}) => {
  const counts: number[] = [];
  const report: string[] = [];
  await app.open({ size: SIZES[0] });
  await app.preset("Ten panes");
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await app.stable();
    const m = await page.evaluate(() => {
      const main = document.querySelector('main[aria-label="Panes"]') as HTMLElement;
      const vis = [...document.querySelectorAll("section[data-pane]")].filter(
        (e) => getComputedStyle(e).display !== "none",
      ) as HTMLElement[];
      const right = Math.max(...vis.map((e) => e.getBoundingClientRect().right));
      return {
        visible: vis.length,
        mainScroll: main.scrollWidth - main.clientWidth,
        docScroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        right,
        vw: window.innerWidth,
      };
    });
    counts.push(m.visible);
    report.push(
      `${size.width}px: ${m.visible} visible panes, rightmost edge ${Math.round(m.right)} of ${m.vw}, scroll overflow main ${m.mainScroll} doc ${m.docScroll}`,
    );
    await app.shot(`14-responsive-${size.width}`);
  }
  console.log(report.join("\n"));
  for (let i = 1; i < counts.length; i++)
    expect(counts[i]!, report.join("\n")).toBeLessThanOrEqual(counts[i - 1]!);
  expect(counts[0]!).toBeGreaterThan(counts[2]!);
  expect(counts[3]).toBe(1);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await app.stable();
    const m = await page.evaluate(() => {
      const main = document.querySelector('main[aria-label="Panes"]') as HTMLElement;
      const vis = [...document.querySelectorAll("section[data-pane]")].filter(
        (e) => getComputedStyle(e).display !== "none",
      ) as HTMLElement[];
      return {
        main: main.scrollWidth - main.clientWidth,
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        right: Math.max(...vis.map((e) => e.getBoundingClientRect().right)) - window.innerWidth,
      };
    });
    expect(m.main, `${size.width}: workspace scrolls sideways`).toBeLessThanOrEqual(1);
    expect(m.doc, `${size.width}: page scrolls sideways`).toBeLessThanOrEqual(1);
    expect(m.right, `${size.width}: a pane runs past the viewport`).toBeLessThanOrEqual(1);
  }
});

test("responsive: single view has a pane switcher that switches panes and restores the layout", async ({
  app,
  page,
}) => {
  await app.open({ size: { width: 1440, height: 900 } });
  await app.preset("Ten panes");
  const urlBefore = new URL(page.url()).search;
  const wide = await app.visibleIds();
  await page.setViewportSize({ width: 390, height: 844 });
  const sw = page.getByRole("navigation", { name: "Panes" });
  await expect(sw).toBeVisible();
  await expect(app.main().getByRole("separator")).toHaveCount(0);
  await expect(app.announcer()).toContainText("One pane at a time");
  const tabs = sw.getByRole("tab");
  expect(await tabs.count()).toBeGreaterThan(5);
  await expect(sw.getByRole("tab", { selected: true })).toHaveCount(1);
  await tabs.nth(3).click();
  await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => app.visibleCount()).toBe(1);
  expect(new URL(page.url()).search).toBe(urlBefore);
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sideways).toBeLessThanOrEqual(1);
  await app.shot("15-single-view-390");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(sw).toHaveCount(0);
  // Exact restore: the same panes show as before single view, even though the switcher moved focus to another pane.
  await expect
    .poll(async () => (await app.visibleIds()).slice().sort())
    .toEqual(wide.slice().sort());
  // And again from a different pane picked in single view (the last tab).
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sw).toBeVisible();
  await tabs.last().click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(sw).toHaveCount(0);
  await expect
    .poll(async () => (await app.visibleIds()).slice().sort())
    .toEqual(wide.slice().sort());
});

test("resizing across widths, narrow headers, and layout-affecting siblings never fires a ResizeObserver loop error", async ({
  app,
  page,
}) => {
  await page.addInitScript(() => {
    const errors: string[] = [];
    (window as unknown as { __roErrors: string[] }).__roErrors = errors;
    window.addEventListener("error", (e) => {
      if (/ResizeObserver loop/i.test(e.message ?? "")) errors.push(e.message);
    });
  });

  // Case 1: Narrow a pane header enough that header-width's ResizeObserver commits data-narrow="actions".
  await app.open({ size: { width: 1200, height: 700 } });
  await app.preset("Ten panes");
  await page.evaluate(() => {
    const h2s = document.querySelectorAll<HTMLElement>("section[data-pane] .jali-pane-title h2");
    for (const h2 of h2s) h2.textContent = "A Very Long Pane Title That Truncates";
    const host = document.querySelector<HTMLElement>("[data-jali]")!;
    host.style.width = "160px";
  });
  await app.stable();
  expect(await page.locator("[data-narrow]").count()).toBeGreaterThan(0);

  // Case 2: A sibling row changes height in reaction to workspace mutations (like a shelf, dock, or
  // status bar), resizing .jali-layout during both viewport and container-only resizes (#213).
  await page.evaluate(() => {
    const host = document.querySelector<HTMLElement>("[data-jali]")!;
    host.style.width = "";
    const layout = document.querySelector<HTMLElement>(".jali-layout")!;
    const mo = new MutationObserver(() => {
      host.style.gridTemplateRows = layout.clientWidth < 1000 ? "96px 1fr 28px" : "48px 1fr 28px";
    });
    mo.observe(layout, { attributes: true, subtree: true, attributeFilter: ["style"] });
  });
  await page.setViewportSize({ width: 850, height: 700 });
  await app.stable();
  expect(
    await page.evaluate(() => document.querySelector<HTMLElement>(".jali-layout")!.clientHeight),
  ).toBeLessThan(600);
  await page.setViewportSize({ width: 1200, height: 700 });
  await app.stable();

  // Case 3: Container-only resize (no window resize event, e.g. sidebar toggle in Electron).
  await page.evaluate(() => {
    document.querySelector<HTMLElement>("[data-jali]")!.style.width = "820px";
  });
  await app.stable();
  expect(
    await page.evaluate(() => document.querySelector<HTMLElement>(".jali-layout")!.clientWidth),
  ).toBe(820);

  const roErrors = await page.evaluate(
    () => (window as unknown as { __roErrors: string[] }).__roErrors,
  );
  expect(roErrors, "window error listener should see 0 ResizeObserver loop errors").toEqual([]);
});
