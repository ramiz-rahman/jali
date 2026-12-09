import { test, expect, review } from "./fixtures/app";

/**
 * The keyboard ladder in a real browser: content first, then the pane layer (docs/DECISIONS.md "Keyboard").
 * Playwright sends keys to the page over CDP, past the browser's own accelerators, so these show what the page does
 * with a key that reaches it; which keys reach a page at all is in docs/research/keyboard-shortcuts.md.
 */
test.describe("Keyboard ladder", () => {
  test("⌘Z / Ctrl+Z in the SQL editor is the editor's undo; a closed pane stays closed", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Query + chart + inspector" });
    const before = await app.visibleCount();
    await page
      .getByRole("button", { name: /^Close / })
      .last()
      .click();
    await expect.poll(() => app.visibleCount()).toBe(before - 1);
    const editor = page.locator("section[data-pane] textarea").first();
    await editor.click();
    await page.keyboard.type(" -- note");
    await expect(editor).toHaveValue(/-- note/);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).not.toHaveValue(/-- note/);
    await expect.poll(() => app.visibleCount()).toBe(before - 1);
    // The pane layer's undo has its own chord, from inside the editor too.
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => app.visibleCount()).toBe(before);
  });

  test("J/K in a grid move its rows; the pane layer takes no character key", async ({
    app,
    page,
  }) => {
    await app.open();
    await app.grid("launches").click({ position: { x: 120, y: 60 } });
    const focused = await app.focusedId();
    await page.keyboard.press("j");
    await page.keyboard.press("k");
    await expect.poll(() => app.focusedId()).toBe(focused);
    await expect(page.getByRole("dialog", { name: "Commands" })).toHaveCount(0);
  });

  test("Esc: the launcher's search first, then the launcher; a peek before maximise", async ({
    app,
    page,
  }) => {
    await app.open();
    await app.pane("launches").click({ position: { x: 100, y: 300 } });
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.press("ControlOrMeta+m");
    await expect(app.isZoomed("launches")).toHaveCount(1);
    await app.grid("launches").focus();
    await page.keyboard.press("Space");
    await expect(app.peek()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(app.peek()).toHaveCount(0);
    await expect(app.isZoomed("launches")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(app.isZoomed("launches")).toHaveCount(0);
  });

  test("Settings lists the keys in this platform's words", async ({ app, page }) => {
    await app.open();
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.type("open settings");
    await page.keyboard.press("Enter");
    const list = page.getByRole("dialog", { name: "Settings" }).getByLabel("Keyboard shortcuts");
    const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
    await expect(list.locator('[data-command-id="pane.zoom"] kbd')).toHaveText(
      mac ? "⇧⌘↵ or ⌘K ⌘M" : "Ctrl+Shift+Enter or Ctrl+K Ctrl+M",
    );
    await expect(list.locator('[data-command-id="pane.split.right"] kbd')).toHaveText(
      mac ? "⌘\\" : "Ctrl+\\",
    );
  });

  test("F6 leaves content that takes every key, even when it claims F6 too (a terminal)", async ({
    app,
    page,
  }) => {
    await app.open({ preset: "Query + chart + inspector" });
    const editor = page.locator("section[data-pane] textarea").first();
    // As xterm.js does: the content owns its keys, and claims and stops every one, F6 included.
    await editor.evaluate((t) => {
      t.parentElement!.dataset.paneKeys = "content";
      t.addEventListener("keydown", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    });
    await editor.click();
    const focused = await app.focusedId();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByRole("dialog", { name: "Commands" })).toHaveCount(0);
    await page.keyboard.press("F6");
    await expect.poll(() => app.focusedId()).not.toBe(focused);
    await expect(editor).not.toBeFocused();
  });

  test("F6 reaches the review queue, where J/K move through applications", async ({
    app,
    page,
  }) => {
    await app.open({
      path: review("?page=loan-review&item=4&tab=application"),
      size: { width: 1440, height: 900 },
    });
    const queue = page.getByRole("listbox", { name: "Loan applications" });
    for (
      let i = 0;
      i < 8 && !(await queue.evaluate((q) => q.contains(document.activeElement)));
      i++
    )
      await page.keyboard.press("F6");
    await expect(queue.getByRole("option", { selected: true })).toBeFocused();
    await page.keyboard.press("j");
    await expect(page).not.toHaveURL(/item=4&/);

    // Both F6 and ⇧F6 leave the queue rail back into a pane (never trapped).
    await page.keyboard.press("F6");
    await expect.poll(() => queue.evaluate((q) => q.contains(document.activeElement))).toBe(false);
    await expect(page.locator('section[data-pane="application"]')).toHaveAttribute(
      "data-focused",
      "true",
    );

    await page.keyboard.press("Shift+F6");
    await expect(queue.getByRole("option", { selected: true })).toBeFocused();
    await page.keyboard.press("Shift+F6");
    await expect.poll(() => queue.evaluate((q) => q.contains(document.activeElement))).toBe(false);
  });
});
