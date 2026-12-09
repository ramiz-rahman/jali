/**
 * Docks (#100): edge docking, APG splitter resize (pointer + keyboard), shared-edge tabs, moving to bottom/float
 * with header dragging, maximise/restore, phone sheet, layout preset independence, and accessibility.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect, review } from "./fixtures/app";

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

test.describe("curated page with docks (loan-review)", () => {
  const openOverview = async (
    page: Page,
    query: string,
    size: { width: number; height: number },
  ) => {
    await page.setViewportSize(size);
    await page.goto(review(query));
    await expect(page.locator('section[data-pane="overview"]')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1 })).not.toBeEmpty();
  };

  for (const variant of [
    { name: "without declared chrome", query: "?page=loan-review&item=4&tab=overview" },
    {
      name: "with declared chrome floor",
      query: "?page=loan-review&item=4&tab=overview&chrome=272,300",
    },
  ]) {
    test(`keeps layout >= minimum, 6px dock gap, and no onePane across desktop widths (${variant.name})`, async ({
      app,
      page,
    }) => {
      await openOverview(page, variant.query, { width: 1440, height: 760 });
      await app.stable();
      await page.getByRole("button", { name: "Toggle Notes dock" }).click();
      const notes = page.locator('aside.jali-dock[data-pane="notes"]');
      const overview = page.locator('section[data-pane="overview"]');
      const layout = page.locator(".jali-layout");
      await expect(notes).toBeVisible();
      await expect(notes).toHaveAttribute("data-dock", "right");

      // Sweep desktop widths down past the float boundary (including 992 -> 912 -> 908).
      for (const width of [1440, 1200, 1024, 992, 950, 916, 912, 910, 908, 860, 768]) {
        await page.setViewportSize({ width, height: 760 });
        await app.stable();
        // Desktop widths must never flip the curated page into phone one-pane mode.
        await expect(layout, `no onePane at ${width}px`).not.toHaveClass(/is-one-pane/);

        const place = await notes.getAttribute("data-dock");
        const oBox = (await overview.boundingBox())!;
        const nBox = (await notes.boundingBox())!;
        if (place === "right") {
          expect(oBox.width, `overview width >= 360 at ${width}px`).toBeGreaterThanOrEqual(359);
          expect(oBox.height, `overview height >= 240 at ${width}px`).toBeGreaterThanOrEqual(239);
          // Pane sits 6px (gap) from the dock, not 12px (double inset).
          const gap = Math.round(nBox.x - (oBox.x + oBox.width));
          expect(gap, `pane-to-dock gap at ${width}px`).toBeGreaterThanOrEqual(5);
          expect(gap, `pane-to-dock gap at ${width}px`).toBeLessThanOrEqual(7);
        }
      }

      // At the tight right-dock edge (912px), dock maximise still works (not refused as onePane).
      await page.setViewportSize({ width: 912, height: 760 });
      await app.stable();
      await expect(layout).not.toHaveClass(/is-one-pane/);
      await notes.getByRole("button", { name: /Maximise/ }).click();
      await expect(notes).toHaveAttribute("data-zoomed", "true");
      await page.keyboard.press("Escape");
      await expect(notes).not.toHaveAttribute("data-zoomed", "true");

      // Move notes to bottom: two-pass solve measures the wrapped header height at 1024px wide and floats when short.
      await page.setViewportSize({ width: 1024, height: 980 });
      await app.stable();
      await notes.getByRole("button", { name: /Dock position/ }).click();
      await page.getByRole("menuitemradio", { name: "Dock bottom" }).click();
      await expect(notes).toHaveAttribute("data-dock", "bottom");

      for (const height of [980, 920, 860, 760, 620]) {
        await page.setViewportSize({ width: 1024, height });
        await app.stable();
        await expect(layout, `no onePane at 1024x${height}`).not.toHaveClass(/is-one-pane/);
        const place = await notes.getAttribute("data-dock");
        const oBox = (await overview.boundingBox())!;
        const nBox = (await notes.boundingBox())!;
        if (place === "bottom") {
          expect(oBox.width, `overview width >= 360 at 1024x${height}`).toBeGreaterThanOrEqual(359);
          expect(oBox.height, `overview height >= 240 at 1024x${height}`).toBeGreaterThanOrEqual(
            239,
          );
          const gap = Math.round(nBox.y - (oBox.y + oBox.height));
          expect(gap, `pane-to-bottom-dock gap at 1024x${height}`).toBeGreaterThanOrEqual(5);
          expect(gap, `pane-to-bottom-dock gap at 1024x${height}`).toBeLessThanOrEqual(7);
        }
      }
      // At 1024×620, wrapped header + tabs + overview min (240) + bottom dock min (260) overflows -> floats cleanly.
      await expect(notes).toHaveAttribute("data-dock", "float");
    });
  }

  test("directional focus (⌘K ⌘arrows) moves accurately between curated page panes and docks", async ({
    app,
    page,
  }) => {
    await openOverview(page, "?page=loan-review&item=4&tab=overview", { width: 1440, height: 900 });
    await app.stable();
    await page.getByRole("button", { name: "Toggle Notes dock" }).click();
    const notes = page.locator('aside.jali-dock[data-pane="notes"]');
    const overview = page.locator('section[data-pane="overview"]');
    await expect(notes).toHaveAttribute("data-dock", "right");

    const chord = async (arrow: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown") => {
      await page.keyboard.press("ControlOrMeta+k");
      await page.keyboard.press(`ControlOrMeta+${arrow}`);
    };

    // Right dock beside overview: ⌘K ⌘→ goes to notes, ⌘K ⌘← returns to overview.
    await overview.click({ position: { x: 40, y: 40 } });
    await expect(overview).toHaveAttribute("data-focused", "true");
    await chord("ArrowRight");
    await expect(notes).toHaveAttribute("data-focused", "true");
    await chord("ArrowLeft");
    await expect(overview).toHaveAttribute("data-focused", "true");

    // Move notes to bottom: ⌘K ⌘↓ goes to notes, ⌘K ⌘↑ returns to overview.
    await notes.getByRole("button", { name: /Dock position/ }).click();
    await page.getByRole("menuitemradio", { name: "Dock bottom" }).click();
    await expect(notes).toHaveAttribute("data-dock", "bottom");
    await overview.click({ position: { x: 40, y: 40 } });
    await expect(overview).toHaveAttribute("data-focused", "true");
    await chord("ArrowDown");
    await expect(notes).toHaveAttribute("data-focused", "true");
    await chord("ArrowUp");
    await expect(overview).toHaveAttribute("data-focused", "true");

    // Clean axe pass on loan-review with Reviewer notes dock open.
    const axe = await new AxeBuilder({ page }).include("[data-jali]").analyze();
    expect(axe.violations).toEqual([]);
  });
});
