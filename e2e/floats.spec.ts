import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

test("floats keep their geometry through reload and Back returns them to the layout", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto("/agents.html");
  const pane = page.locator('section[data-pane="search"]');
  const start = pane.getByRole("button", { name: "Float Search agent" });
  await expect(start).toBeVisible();
  await start.click();
  const dock = pane.getByRole("button", { name: "Dock Search agent" });
  await expect(dock).toBeVisible();
  await expect(page).toHaveURL(/\?.+/);
  await page.goBack();
  await expect(start).toBeVisible();
  await page.goForward();
  await expect(dock).toBeVisible();
  const move = pane.getByRole("button", { name: "Move floating Search agent" });
  const resize = pane.getByRole("button", { name: "Resize floating Search agent" });
  const before = (await pane.boundingBox())!;
  await move.press("ArrowLeft");
  await expect.poll(async () => Math.round((await pane.boundingBox())!.x - before.x)).toBe(-12);
  await resize.press("ArrowDown");
  await expect
    .poll(async () => Math.round((await pane.boundingBox())!.height - before.height))
    .toBe(12);
  const drag = async (button: typeof move, x: number, y: number) => {
    const box = (await button.boundingBox())!;
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 10 + x, box.y + 10 + y, { steps: 5 });
    await page.mouse.up();
  };
  await drag(move, -60, 40);
  await expect.poll(async () => Math.round((await pane.boundingBox())!.x - before.x)).toBe(-72);
  await drag(resize, 32, 16);
  await expect
    .poll(async () => Math.round((await pane.boundingBox())!.width - before.width))
    .toBe(32);
  const link = page.url();
  await page.reload();
  await expect(dock).toBeVisible();
  await expect
    .poll(async () => Math.round((await pane.boundingBox())!.width - before.width))
    .toBe(32);
  const copy = await context.newPage();
  await copy.goto(link);
  await expect(copy.getByRole("button", { name: "Dock Search agent" })).toBeVisible();
  await copy.close();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dock.press("Enter");
  await expect(start).toBeVisible();
  await start.press("Enter");
  await expect(move).toBeVisible();
  await drag(move, -8 - (await move.boundingBox())!.x, 0);
  await expect(start).toBeVisible();
  await start.press("Enter");
  await page.setViewportSize({ width: 390, height: 730 });
  await expect(pane.locator('[data-sheet="true"]')).toBeVisible();
  await dock.click();
  await expect(dock).toHaveCount(0);
});
