/**
 * Docks (#100): edge docking, APG splitter resize (pointer + keyboard), shared-edge tabs, moving to bottom/float
 * with header dragging, maximise/restore, phone sheet, layout preset independence, and accessibility.
 */
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures/app";

test("opens a dock from the toolbar, resizes by splitter, switches shared-edge tabs, moves to float, and stays open across presets", async ({
  app,
  page,
}) => {
  await app.open();

  // Open the Scratchpad dock from the topbar button.
  const toggle = page.getByRole("button", { name: "Toggle Scratchpad dock" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");

  const scratchpad = page.locator('aside.jali-dock[data-pane="scratchpad"]');
  await expect(scratchpad).toBeVisible();
  await expect(scratchpad).toHaveAttribute("data-dock", "right");

  // Resize via keyboard on the APG separator.
  const beforeBox = (await scratchpad.boundingBox())!;
  const sep = page.locator('.jali-dock-divider[data-dock-divider="right"]');
  await sep.focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await expect
    .poll(async () => Math.round((await scratchpad.boundingBox())!.width))
    .toBeGreaterThan(Math.round(beforeBox.width) + 40);

  // Double-click resets back to default width.
  await sep.dblclick();
  await expect
    .poll(async () => Math.round((await scratchpad.boundingBox())!.width))
    .toBeCloseTo(Math.round(beforeBox.width), -1);

  // Open the second right dock ("Diagram") via ⌘K -> shared-edge tabs appear!
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Commands" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill("Toggle Diagram");
  await page.keyboard.press("Enter");

  const diagram = page.locator('aside.jali-dock[data-pane="diagram"]');
  await expect(diagram).toBeVisible();
  const tabs = diagram.getByRole("tab");
  await expect(tabs).toHaveCount(2);
  await tabs.first().click();
  await expect(scratchpad).toBeVisible();

  // Close Diagram, then float Scratchpad from its position menu and drag its header.
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("dialog", { name: "Commands" }).getByRole("combobox").fill("Toggle Diagram");
  await page.keyboard.press("Enter");
  await expect(diagram).toHaveCount(0);

  await scratchpad.getByRole("button", { name: /Dock position/ }).click();
  await page.getByRole("menuitemradio", { name: "Float" }).click();
  await expect(scratchpad).toHaveAttribute("data-dock", "float");

  const floatBefore = (await scratchpad.boundingBox())!;
  const header = scratchpad.locator(".jali-dock-header");
  const hBox = (await header.boundingBox())!;
  await page.mouse.move(hBox.x + 60, hBox.y + hBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(hBox.x - 40, hBox.y + hBox.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.round((await scratchpad.boundingBox())!.x))
    .toBeLessThan(Math.round(floatBefore.x) - 30);

  // Switching layout presets leaves the open dock untouched.
  await page.getByRole("button", { name: "One table" }).click();
  await expect(scratchpad).toBeVisible();
  await expect(scratchpad).toHaveAttribute("data-dock", "float");

  // Maximise dock, then Escape restores it.
  await scratchpad.getByRole("button", { name: /Maximise/ }).click();
  await expect(scratchpad).toHaveAttribute("data-zoomed", "true");
  await page.keyboard.press("Escape");
  await expect(scratchpad).not.toHaveAttribute("data-zoomed", "true");

  // Clean axe pass with an open dock.
  const axe = await new AxeBuilder({ page }).include("[data-jali]").analyze();
  expect(axe.violations).toEqual([]);
});

test("shows an open dock as a phone sheet below phone width and returns it to its edge when widened", async ({
  app,
  page,
}) => {
  await app.open();
  await page.getByRole("button", { name: "Toggle Scratchpad dock" }).click();
  const scratchpad = page.locator('aside.jali-dock[data-pane="scratchpad"]');
  await expect(scratchpad).toHaveAttribute("data-dock", "right");

  await page.setViewportSize({ width: 420, height: 760 });
  await expect(scratchpad).toHaveAttribute("data-dock", "sheet");
  await expect(page.locator(".jali-dock-scrim")).toBeVisible();

  // Mid width (1280px) fits the 3 layout panes unfolded, so Rule 6 floats the dock instead of folding the work.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(scratchpad).toHaveAttribute("data-dock", "float");

  // Full desktop width (1600px) returns the dock to its chosen right edge.
  await page.setViewportSize({ width: 1600, height: 800 });
  await expect(scratchpad).toHaveAttribute("data-dock", "right");
});
