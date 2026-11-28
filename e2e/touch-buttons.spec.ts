/**
 * Without hover (touch), a pane's header buttons show on the focused pane only (pane.css): a tap on another pane
 * focuses it, and its buttons come. With hover, every pane shows them, the unfocused ones dimmed.
 */
import { test, expect } from "./fixtures/app";

const shown = (page: import("@playwright/test").Page, pane: string) =>
  page
    .locator(`section[data-pane="${pane}"] .jali-pane-actions`)
    .evaluate((el) => getComputedStyle(el).visibility);

test.describe("a pane's header buttons on touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 900 } });

  test("show on the focused pane only, and come to the pane a tap focuses", async ({
    app,
    page,
  }) => {
    test.skip(
      !(await page.evaluate(() => matchMedia("(hover: none)").matches)),
      "this browser emulates no touch screen",
    );
    await app.open({ size: { width: 1280, height: 900 } });
    const panes = await page
      .locator("section[data-pane]:visible")
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.pane!));
    expect(panes.length).toBeGreaterThan(1);
    const focused = await page
      .locator("section[data-pane][data-focused]")
      .evaluate((e) => (e as HTMLElement).dataset.pane!);
    const other = panes.find((p) => p !== focused)!;
    expect(await shown(page, focused)).toBe("visible");
    expect(await shown(page, other)).toBe("hidden");
    await page.locator(`section[data-pane="${other}"] .jali-pane-title h2`).tap();
    await expect.poll(() => shown(page, other)).toBe("visible");
    await expect.poll(() => shown(page, focused)).toBe("hidden");
  });
});
