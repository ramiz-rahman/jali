import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Locator, type Page } from "@playwright/test";

const box = async (pane: Locator) => {
  const b = (await pane.boundingBox())!;
  return { x: b.x, y: b.y, width: b.width, height: b.height };
};
/** Press at a point of the pane, move by `dx`, `dy`, and let go. */
async function drag(page: Page, at: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + dx, at.y + dy, { steps: 5 });
  await page.mouse.up();
}

async function desk(page: Page) {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto("/agents.html");
  const pane = page.locator('section[data-pane="search"]');
  const button = (name: string) => pane.getByRole("button", { name, exact: true });
  const float = button("Float Search agent");
  const dock = button("Dock Search agent");
  await expect(float).toBeVisible();
  return { pane, button, float, dock };
}

test("floats keep their geometry through reload and Back returns them to the layout", async ({
  page,
  context,
}) => {
  const { pane, button, float, dock } = await desk(page);
  await float.click();
  await expect(dock).toBeVisible();
  await expect(page).toHaveURL(/\?.+/);
  await page.goBack();
  await expect(float).toBeVisible();
  await page.goForward();
  await expect(dock).toBeVisible();
  const before = await box(pane);
  await button("Move floating Search agent").press("ArrowLeft");
  await expect.poll(() => box(pane)).toMatchObject({ x: before.x - 12 });
  await button("Resize floating Search agent").press("ArrowDown");
  await expect.poll(() => box(pane)).toMatchObject({ height: before.height + 12 });
  const placed = await box(pane);
  const link = page.url();
  await page.reload();
  await expect(dock).toBeVisible();
  await expect.poll(() => box(pane)).toEqual(placed);
  const copy = await context.newPage();
  await copy.goto(link);
  await expect(copy.getByRole("button", { name: "Dock Search agent" })).toBeVisible();
  await copy.close();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dock.press("Enter");
  await expect(float).toBeVisible();
});

test("a floating pane moves by its header, resizes from any side, and goes back at the edge", async ({
  page,
}) => {
  const { pane, float, dock } = await desk(page);
  await float.click();
  await expect(dock).toBeVisible();
  // On its title: a narrow header's middle is its buttons.
  const header = async () => {
    const b = await box(pane);
    return { x: b.x + 60, y: b.y + 20 };
  };
  const from = await box(pane);
  // A click on the header changes nothing, and adds nothing to Back.
  const { x, y } = await header();
  const entries = await page.evaluate(() => history.length);
  await page.mouse.click(x, y);
  await drag(page, await header(), -60, 40);
  await expect.poll(() => box(pane)).toEqual({ ...from, x: from.x - 60, y: from.y + 40 });
  expect(await page.evaluate(() => history.length)).toBe(entries + 1);

  // The side pulled moves; the one across from it stays.
  let b = await box(pane);
  await drag(page, { x: b.x + 2, y: b.y + 200 }, -30, 0);
  await expect.poll(() => box(pane)).toEqual({ ...b, x: b.x - 30, width: b.width + 30 });
  b = await box(pane);
  await drag(page, { x: b.x + b.width - 5, y: b.y + b.height - 5 }, 32, 16);
  await expect.poll(() => box(pane)).toEqual({ ...b, width: b.width + 32, height: b.height + 16 });
  b = await box(pane);
  // Pull past the minimum while keeping the pointer inside the viewport in Firefox.
  await drag(page, { x: b.x + 2, y: b.y + 200 }, b.width - 50, 0);
  await expect.poll(async () => (await box(pane)).x + (await box(pane)).width).toBe(b.x + b.width);
  expect((await box(pane)).width).toBeGreaterThanOrEqual(240);

  // Escape gives the drag up.
  b = await box(pane);
  const at = await header();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 50, at.y + 50, { steps: 3 });
  expect(await box(pane)).toEqual({ ...b, x: b.x - 50, y: b.y + 50 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect.poll(() => box(pane)).toEqual(b);

  // Parked at the top it still floats; let go past the workspace's edge, it goes back.
  const top = (await box(page.locator(".jali-layout-inner"))).y;
  await drag(page, await header(), 0, top - b.y);
  await expect.poll(() => box(pane)).toEqual({ ...b, y: top });
  await expect(dock).toBeVisible();
  const to = await header();
  await drag(page, to, -to.x, 0);
  await expect(float).toBeVisible();
});

test("on a phone the floating pane is a sheet, and Dock puts it back", async ({ page }) => {
  const { pane, float, dock } = await desk(page);
  await float.click();
  await page.setViewportSize({ width: 390, height: 730 });
  await expect(dock).toBeVisible();
  await expect.poll(async () => (await box(pane)).y).toBeGreaterThan(50);
  await dock.click();
  await expect(dock).toHaveCount(0);
});
