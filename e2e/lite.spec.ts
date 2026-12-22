import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1224, height: 720 });
  await page.goto("/lite.html");
  await expect(page.getByRole("separator")).toHaveCount(2);
});

test("drafts survive folding and switching tabs, and preferences survive reload", async ({
  page,
}) => {
  const tab = page.getByRole("tab", { name: "Questions" });
  const editor = page.getByRole("textbox", { name: "Questions" });
  const divider = page.getByRole("separator").first();
  await divider.press("ArrowRight");
  await expect(divider).toHaveAttribute("aria-valuenow", "404");
  await page.getByRole("tab", { name: "Notes" }).press("ArrowRight");
  await expect(tab).toBeFocused();
  await editor.fill("A private draft");
  await page.setViewportSize({ width: 390, height: 720 });
  await expect(page.getByRole("tab")).toHaveCount(4);
  await page.getByRole("tab", { name: "Launches" }).click();
  await page.getByRole("button", { name: "Apollo 11" }).click();
  await page.getByRole("tab", { name: "Detail" }).click();
  await expect(page.getByRole("heading", { name: "Apollo 11" })).toBeVisible();
  await tab.click();
  await expect(editor).toHaveValue("A private draft");
  expect(await page.evaluate(() => localStorage.getItem("launch-notes-layout"))).not.toContain(
    "A private draft",
  );
  await page.reload();
  await expect(editor).toBeVisible();
  await expect(editor).toHaveValue("");
  await page.setViewportSize({ width: 1224, height: 720 });
  await expect(divider).toHaveAttribute("aria-valuenow", "404");
  await expect(tab).toHaveAttribute("aria-selected", "true");
});

test("a drag previews its change, Escape cancels, Enter resets", async ({ page }) => {
  const grip = page.getByRole("separator").first();
  const { x, y } = (await grip.boundingBox())!;
  const drag = async () => {
    await page.mouse.move(x + 6, y + 60);
    await page.mouse.down();
    // Observe the intermediate preview before sending the final movement.
    await page.mouse.move(x + 36, y + 60);
    await expect(grip).toHaveAttribute("aria-valuenow", "422");
    await page.mouse.move(x + 66, y + 60);
    await expect(grip).toHaveAttribute("aria-valuenow", "452");
  };
  await drag();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(grip).toHaveAttribute("aria-valuenow", "392");
  await drag();
  await page.mouse.up();
  await page.reload();
  await expect(grip).toHaveAttribute("aria-valuenow", "452");
  await grip.press("Enter");
  await expect(grip).toHaveAttribute("aria-valuenow", "392");
});

test("F6 cycles visible panes and invalid preferences fall back to the supplied tree", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("launch-notes-layout", "{"));
  await page.reload();
  await page.getByRole("textbox", { name: "Notes" }).press("F6");
  await expect(page.getByRole("region", { name: "Launches" })).toBeFocused();
  await page.keyboard.press("Shift+F6");
  await expect(page.getByRole("tabpanel", { name: "Notes" })).toBeFocused();
});

test("RTL reverses horizontal divider and tab keys", async ({ page }) => {
  await page.addInitScript(() =>
    document.addEventListener("readystatechange", () => {
      document.documentElement.dir = "rtl";
    }),
  );
  await page.reload();
  const grip = page.getByRole("separator").first();
  await expect(page.locator(".jali-lite")).toHaveAttribute("dir", "rtl");
  await grip.press("ArrowLeft");
  await expect(grip).toHaveAttribute("aria-valuenow", "404");
  await page.getByRole("tab", { name: "Notes" }).press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Questions" })).toBeFocused();
});

test("a focused editor stays visible when its pane folds", async ({ page }) => {
  const editor = page.getByRole("textbox", { name: "Notes" });
  await editor.fill("Still typing");
  await page.setViewportSize({ width: 380, height: 720 });
  await expect(page.getByRole("tab")).toHaveCount(4);
  await expect(editor).toBeFocused();
});

test("tiled and folded panels pass axe checks", async ({ page }) => {
  for (const width of [1224, 380]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(page.getByRole("tab")).toHaveCount(width === 380 ? 4 : 2);
    const result = await new AxeBuilder({ page })
      .include(".jali-lite")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  }
});

test("Lite returns focus when a splitter or folded tab disappears", async ({ page }) => {
  await page.getByRole("separator", { name: "Resize Detail" }).focus();
  await page.setViewportSize({ width: 640, height: 720 });
  await expect(page.locator(".jali-lite-body:focus")).toBeVisible();
  await page.getByRole("tab", { name: "Detail" }).focus();
  await page.setViewportSize({ width: 1440, height: 720 });
  await expect(page.getByRole("region", { name: "Detail" })).toBeFocused();
});
test("Lite remembers the focused panel across folding and reload", async ({ page }) => {
  await page.getByRole("region", { name: "Detail" }).focus();
  await page.setViewportSize({ width: 640, height: 720 });
  const detail = page.getByRole("tab", { name: "Detail" });
  await expect(detail).toHaveAttribute("aria-selected", "true");
  await page.reload();
  await expect(detail).toHaveAttribute("aria-selected", "true");
});

test("Lite follows the page's theme: dark mode, a light scope, and the app's own tokens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/lite.html");
  /** Whether a pane is dark: its background darker than its text. */
  const dark = () =>
    page
      .locator(".jali-lite-body")
      .first()
      .evaluate((el) => {
        const { backgroundColor, color } = getComputedStyle(el);
        const light = (c: string) =>
          (c.match(/[\d.]+/g) ?? []).slice(0, 3).reduce((n, v) => n + +v, 0);
        return light(backgroundColor) < light(color);
      });
  const contrast = async () =>
    (await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze()).violations;
  expect(await dark()).toBe(true);
  expect(await contrast()).toEqual([]);
  await page.evaluate(() => document.documentElement.classList.add("light"));
  expect(await dark()).toBe(false);
  await page.emulateMedia({ colorScheme: "light" });
  await page.evaluate(() => (document.documentElement.className = "dark"));
  expect(await dark()).toBe(true);
  await page.evaluate(() => (document.documentElement.className = ""));
  expect(await dark()).toBe(false);
  expect(await contrast()).toEqual([]);

  // A token set on any ancestor reaches it, as it does the full workspace.
  await page.evaluate(() => {
    document.body.style.setProperty("--jali-surface", "rgb(1, 2, 3)");
    document.body.style.setProperty("--jali-accent", "rgb(4, 5, 6)");
  });
  await expect(page.locator(".jali-lite-body").first()).toHaveCSS(
    "background-color",
    "rgb(1, 2, 3)",
  );
  await expect(page.getByRole("tab", { selected: true }).first()).toHaveCSS(
    "color",
    "rgb(4, 5, 6)",
  );
});

test("Lite's dividers and selected tab show in forced colours", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium emulates forced colours");
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/lite.html");
  const [mark, behind] = await page
    .getByRole("separator")
    .first()
    .evaluate((el) => [
      getComputedStyle(el, "::after").backgroundColor,
      getComputedStyle(document.body).backgroundColor,
    ]);
  expect(mark).not.toBe(behind);
  await expect(page.getByRole("tab", { selected: true }).first()).toHaveCSS(
    "text-decoration-line",
    "underline",
  );
});
