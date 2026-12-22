import { expect, test } from "@playwright/test";

test("the introduction offers a path for each reader", async ({ page }) => {
  await page.goto("/");
  // The words people search for, in the title and at the top of the page.
  await expect(page).toHaveTitle("Jali: Resizable panes for React apps");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Resizable panes for React apps",
  );
  await page.goto("/get-started/introduction");
  const links = page.locator(".article .cards").first().getByRole("link");
  await expect(links).toHaveCount(3);
  for (const [i, href] of [
    "/get-started/why-jali",
    "/get-started/quickstart",
    "/reference/overview",
  ].entries()) {
    await expect(links.nth(i)).toHaveAttribute("href", href);
  }
});

test("the homepage offers a runnable example and the files to build it", async ({ page }) => {
  await page.goto("/");
  const actions = page.locator(".landing-buttons-hero");
  await expect(actions.getByRole("link", { name: "Quickstart" })).toHaveAttribute(
    "href",
    "/get-started/quickstart",
  );
  await expect(actions.getByRole("link", { name: "Open playground" })).toHaveAttribute(
    "href",
    "/apps/playground/",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  const demo = page.locator("#quickstart");
  await demo.scrollIntoViewIfNeeded();
  await expect(demo.getByRole("button", { name: "Open note 2" })).toBeInViewport();
  await demo.getByRole("tab", { name: "app.css" }).click();
  await expect(demo.locator(".code:visible")).toContainText("height: 100%");
});

test("each comparison leads to a migration guide with a copyable example", async ({ page }) => {
  for (const slug of ["dockview", "flexlayout", "golden-layout", "react-resizable-panels"]) {
    await page.goto("/compare/" + slug);
    await page.locator(`.article a[href="/migrate/${slug}"]`).click();
    await expect(page).toHaveURL(new RegExp("/migrate/" + slug + "$"));
    await expect(page.locator(".article")).toContainText("createJali");
    const md = await page.request.get("/migrate/" + slug + ".md");
    expect(await md.text()).toContain("createJali");
  }
});

test("the sidebar opens the current section and supports exploring another with the keyboard", async ({
  page,
}) => {
  await page.goto("/reference/react");
  const nav = page.getByRole("navigation", { name: "Docs", exact: true });
  await expect(nav.locator('[aria-current="page"]')).toBeInViewport();
  await expect(nav.locator("details[open] summary")).toHaveText("Reference");
  await expect(nav.getByRole("link", { name: "Playground" })).toHaveAttribute(
    "href",
    "/apps/playground/",
  );
  const start = nav.locator("summary", { hasText: "Get started" });
  await start.press("Enter");
  await nav.getByRole("link", { name: "Quickstart" }).click();
  await expect(page).toHaveURL(/\/get-started\/quickstart$/);
  await nav.getByRole("link", { name: "Find a task" }).click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText("Find a task");
  await expect(nav.locator("details[open] summary")).toHaveText("Guides");
});

test("the phone menu reveals the current example and releases the page on resize", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 568 });
  await page.goto("/examples/trips");
  const open = page.getByRole("button", { name: "Open the docs menu" });
  const drawer = page.getByRole("dialog", { name: "Docs menu" });
  await open.click();
  await expect(drawer.locator('[aria-current="page"]')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await open.click();
  await page.setViewportSize({ width: 1024, height: 650 });
  await expect(drawer).toBeHidden();
  await expect(page.locator('.sidebar [aria-current="page"]')).toBeInViewport();
});

test("opening the last section on a phone brings its links into view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/get-started/introduction");
  await page.getByRole("button", { name: "Open the docs menu" }).click();
  const drawer = page.getByRole("dialog", { name: "Docs menu" });
  await drawer.locator("summary", { hasText: "Examples" }).click();
  const overview = drawer.getByRole("link", { name: "Overview", exact: true });
  await expect(overview).toBeInViewport({ ratio: 1 });
  await overview.click();
  await expect(page).toHaveURL(/\/examples$/);
});

test("search opens a nested option and preserves its link on reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/reference/overview");
  await page.keyboard.press("/");
  const input = page.getByRole("combobox", { name: "Search the docs" });
  await input.fill("keyboard.scope");
  await page.getByRole("option").filter({ hasText: "createJali.keyboard.scope" }).click();
  const target = page.locator('[id="createJali.keyboard.scope"]');
  await expect(target).toBeInViewport();
  await expect(target.locator(".ref-param-link")).toHaveAttribute(
    "href",
    "#createJali.keyboard.scope",
  );
  await page.reload();
  await expect(target).toBeInViewport();
  await page.goto("/reference/core/types#PaneOptions.height.min");
  await expect(page.locator('[id="PaneOptions.height.min"]')).toBeInViewport();
});

test("parameter searches have unique destinations in their own entries", async ({ request }) => {
  const { pages } = (await (await request.get("/search.json")).json()) as {
    pages: { path: string; parameters?: string[] }[];
  };
  for (const { path, parameters } of pages) {
    if (!parameters) continue;
    const html = await (await request.get(path)).text();
    const ids = new Set(
      [...html.matchAll(/class="ref-param" id="([^"]+)"/g)].map((match) => match[1]),
    );
    expect(new Set(parameters).size).toBe(parameters.length);
    expect(ids).toEqual(new Set(parameters));
    for (const id of parameters) expect(id).toMatch(/^[^.]+\..+/);
  }
});
