/**
 * User journeys the area specs don't walk end to end: a keyboard-only person working the docks' shared-edge tabs, a
 * dock closed from the keyboard giving focus back, the docks' handles while a pane is maximised, and a drag the
 * window's resize cuts across the phone breakpoint. Each step is what a person does, with real keys and the pointer.
 */
import { test, expect } from "./fixtures/app";

const dock = (page: import("@playwright/test").Page, id: string) =>
  page.locator(`aside.jali-dock[data-pane="${id}"]`);

/** ⌘K, a command by name, Enter. */
async function command(page: import("@playwright/test").Page, name: string) {
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Commands" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox").fill(name);
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
}

test.describe("Docks from the keyboard alone", () => {
  test("arrows move along the shared-edge tabs, and focus stays on the strip", async ({
    app,
    page,
  }) => {
    await app.open({ size: { width: 1920, height: 1000 } });
    await command(page, "Toggle Scratchpad");
    await command(page, "Toggle Diagram");
    const tabs = dock(page, "diagram").getByRole("tab");
    await expect(tabs).toHaveCount(2);
    // A tab reads its pane's title, not the dock's label, so each strip is found by its dock.
    const selected = (id: string) => dock(page, id).getByRole("tab", { selected: true });
    await selected("diagram").focus();
    await expect(selected("diagram")).toBeFocused();

    await page.keyboard.press("ArrowLeft");
    await expect(dock(page, "scratchpad")).toBeVisible();
    // APG tabs: the newly selected tab has focus, so the next arrow is the strip's again.
    await expect(selected("scratchpad")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(dock(page, "diagram")).toBeVisible();
    await expect(selected("diagram")).toBeFocused();
  });

  test("closing a dock gives focus back to the pane the person came from", async ({
    app,
    page,
  }) => {
    await app.open({ size: { width: 1920, height: 1000 } });
    const ids = await app.visibleIds();
    expect(ids.length).toBeGreaterThan(1);
    const from = ids[ids.length - 1]!;
    await app.heading(from).click();
    await expect(app.pane(from)).toHaveAttribute("data-focused", "true");

    await command(page, "Toggle Scratchpad");
    await expect(dock(page, "scratchpad")).toHaveAttribute("data-focused", "true");
    await dock(page, "scratchpad")
      .getByRole("button", { name: /^Close/ })
      .click();
    await expect(dock(page, "scratchpad")).toHaveCount(0);
    await expect(app.pane(from)).toHaveAttribute("data-focused", "true");
    expect(
      await page.evaluate(() =>
        document.activeElement?.closest("[data-pane]")?.getAttribute("data-pane"),
      ),
    ).toBe(from);
  });

  test("a dock stays beside a maximised layout pane, and its handle still resizes it from the keyboard", async ({
    app,
    page,
  }) => {
    await app.open({ size: { width: 1920, height: 1000 } });
    await page.getByRole("button", { name: "Toggle Scratchpad dock" }).click();
    await expect(dock(page, "scratchpad")).toHaveAttribute("data-dock", "right");
    const first = (await app.visibleIds())[0]!;
    await app
      .pane(first)
      .getByRole("button", { name: /^Maximise/ })
      .click();
    await expect(app.pane(first)).toHaveAttribute("data-zoomed", "true");
    // Maximising takes the layout's room, not the edges': the dock is still there, not covered, and still usable.
    await expect(dock(page, "scratchpad")).toBeVisible();
    await expect(dock(page, "scratchpad")).not.toHaveAttribute("data-covered", "true");

    // Its handle takes focus and resizes it: wider by Shift+ArrowLeft, as it does with no pane maximised.
    const handle = page.locator('.jali-dock-divider[data-dock-divider="right"]');
    const before = (await dock(page, "scratchpad").boundingBox())!.width;
    await handle.focus();
    await expect(handle).toBeFocused();
    await page.keyboard.press("Shift+ArrowLeft");
    await expect
      .poll(async () => (await dock(page, "scratchpad").boundingBox())!.width)
      .toBeGreaterThan(before + 40);
    await expect(app.pane(first)).toHaveAttribute("data-zoomed", "true");
  });
});

test.describe("Resizing the window", () => {
  test("across the phone breakpoint in the middle of a divider drag leaves a sound layout", async ({
    app,
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await app.open({ size: { width: 1600, height: 900 } });
    const sep = (await app.separator(0).boundingBox())!;
    const x = sep.x + sep.width / 2,
      y = sep.y + sep.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 4 });
    // The window narrows to a phone while the button is still down, then the drag goes on and ends.
    await page.setViewportSize({ width: 390, height: 800 });
    await page.mouse.move(x + 120, y, { steps: 4 });
    await page.mouse.up();
    await app.stable();
    await page.setViewportSize({ width: 1600, height: 900 });
    await app.stable();

    // No two panes on screen overlap, and the divider preview is gone.
    const boxes = Object.entries(await app.byId());
    for (const [a, ra] of boxes)
      for (const [b, rb] of boxes) {
        if (a >= b) continue;
        const overlap =
          Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x) > 1 &&
          Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y) > 1;
        expect(overlap, `${a} overlaps ${b}`).toBe(false);
      }
    await expect(app.dividerPreview()).toBeHidden();
    expect(errors).toEqual([]);
  });
});
