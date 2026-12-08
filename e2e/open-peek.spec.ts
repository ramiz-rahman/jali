import { test, expect } from "./fixtures/app";

test.describe("Open and peek", () => {
  test("open beside from a list with no detail opens one that follows; focus stays in the list; J/K still move", async ({
    app,
    page,
  }) => {
    await app.open();
    expect(await app.visibleIds()).toEqual(["launches", "launch", "rocket"]);
    await expect(app.heading("launch")).toHaveText("launch 1957 ALP");
    // Selecting a row shows it in the detail that follows the list (e2e/follow.spec.ts).
    // Click the first cell so the click never lands on a foreign-key link button when the row widens.
    await app
      .row("launches", /^1958 BET\b/)
      .getByRole("gridcell")
      .first()
      .click();
    await expect(app.heading("launch")).toHaveText("launch 1958 BET");
    expect(await app.visibleIds()).toEqual(["launches", "launch", "rocket"]);

    // With no detail, ⌥↵ opens one beside, and it follows.
    await app
      .pane("launch")
      .getByRole("button", { name: /^Close/ })
      .click();
    await app
      .row("launches", /^1958 BET\b/)
      .getByRole("gridcell")
      .first()
      .click();
    await page.keyboard.press("Alt+Enter");
    await expect.poll(() => app.visibleCount()).toBe(3);
    await expect(
      app.page
        .locator("section[data-pane]")
        .filter({ hasText: "launch 1958 BET" })
        .locator(".jali-follow-toggle"),
    ).toHaveAttribute("data-follow", "following");
    // Focus is still in the list.
    await expect(app.pane("launches")).toHaveAttribute("data-focused", "true");
    await expect.poll(() => app.focusIn("launches")).toBe(true);
    const selected = app.pane("launches").getByRole("row", { selected: true });
    await page.keyboard.press("j");
    await expect(selected).toHaveAttribute("aria-rowindex", "7");
    await page.keyboard.press("k");
    await expect(selected).toHaveAttribute("aria-rowindex", "6");
    await app.shot("01-open-beside-replaces");
  });

  test("peek with Space, follow with J, Open beside, Esc", async ({ app, page }) => {
    // No detail follows the list in this layout, so Space opens the peek sheet.
    await app.open({ preset: "One table" });
    await app.row("launches", /^1957-F01\b/).click();
    await page.keyboard.press("Space");
    const peek = app.peek();
    await expect(peek).toBeVisible();
    await expect(peek).toContainText("launch 1957-F01");
    // A peek is never in the address.
    expect(page.url()).not.toContain("peek=");
    await app.shot("02-peek");

    // The list stays usable and the peek follows the selection.
    await page.keyboard.press("j");
    await expect(peek).toContainText("launch 1958 ALP");

    // Esc closes it.
    await page.keyboard.press("Escape");
    await expect(peek).toBeHidden();
    expect(page.url()).not.toContain("peek=");

    // Open beside: becomes a real pane in the linked slot.
    await page.keyboard.press("Space");
    await expect(peek).toBeVisible();
    await peek.getByRole("button", { name: /Open beside/ }).click();
    await expect(peek).toBeHidden();
    await expect(
      page.locator('section[data-kind="record"]').getByRole("heading", { level: 2 }),
    ).toHaveText("launch 1958 ALP");
  });

  test("a reload or a shared link closes the peek; an older link's ?peek= is ignored", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "One table" });
    await app.row("launches", /^1957 BET\b/).click();
    await page.keyboard.press("Space");
    await expect(app.peek()).toBeVisible();
    const other = await app.fork(page.url());
    await expect(other.pane("launches")).toBeVisible();
    await expect(other.peek()).toBeHidden();
    // An older link that still carries a peek opens without it.
    const old = new URL(page.url());
    old.searchParams.set("peek", "record~table=launches~id=1957 BET");
    const third = await app.fork(old.href);
    await expect(third.pane("launches")).toBeVisible();
    await expect(third.peek()).toBeHidden();
  });
});
