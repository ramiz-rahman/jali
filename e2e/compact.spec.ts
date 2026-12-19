import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

test("compact uses the instance to reveal, open, restore and close editors", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 820 });
  await page.goto("/compact.html");
  const tools = page.getByRole("toolbar");
  const tab = (name: string) => tools.getByRole("button", { name, exact: true });
  const editor = page.getByRole("textbox", { name: "Editor 2" });
  await tab("Editor 1").press("ArrowRight");
  await expect(tab("Editor 2")).toBeFocused();
  await editor.fill("Keep this draft");
  await page.setViewportSize({ width: 390, height: 780 });
  await tab("List").click();
  await expect(editor).toBeHidden();
  await tab("Editor 2").click();
  await expect(page.getByRole("region", { name: "Editor 2" })).toBeFocused();
  await expect(editor).toHaveValue("Keep this draft");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 820 });
  await tab("List").click();
  await page.getByRole("button", { name: "Open editor 3" }).click();
  await expect(tab("Editor 3")).toBeVisible();
  await page.reload();
  await tab("Editor 3").click();
  await page.getByRole("button", { name: "Close Editor 3" }).click();
  await expect(tab("Editor 3")).toHaveCount(0);
  await page.reload();
  await expect(tab("Editor 1")).toBeVisible();
  await expect(tab("Editor 3")).toHaveCount(0);
});

test("compact follows changes to the surrounding reading direction", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 820 });
  await page.goto("/compact.html");
  const tools = page.getByRole("toolbar");
  const first = tools.getByRole("button", { name: "List" });
  const detail = tools.getByRole("button", { name: "Detail" });
  const x = async (name: string) => (await page.getByRole("region", { name }).boundingBox())!.x;
  await expect(first).toBeVisible();
  await page.locator("main").evaluate((el) => el.setAttribute("dir", "rtl"));
  await expect.poll(async () => (await x("List")) > (await x("Detail"))).toBe(true);
  await first.press("ArrowLeft");
  await expect(detail).toBeFocused();
  await page.locator("main").evaluate((el) => el.setAttribute("dir", "ltr"));
  await expect.poll(async () => (await x("List")) < (await x("Detail"))).toBe(true);
  await detail.press("ArrowLeft");
  await expect(first).toBeFocused();
});
