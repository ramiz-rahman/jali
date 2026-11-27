/**
 * axe on Jali's own parts: a tab strip with tabs and a tucked tab, the shelf, the palette and a curated page's tabs.
 * Scoped to the workspace root and its dialog layer, so the app's own panes and chrome are not what is judged.
 */
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { test, expect, review } from "./fixtures/app";

/** What Jali renders: the panes (or a curated page's tabs and panes), the shelf and the dialog layer. The app's top bar
 *  and status line sit inside the root but are the app's, and a pane's content is the app's. */
const JALI = [
  ".jali-layout",
  ".jali-page-nav",
  "[data-shelf]",
  "[data-jali-layer]",
  ".jali-tab-menu",
];

async function axe(page: Page) {
  let b = new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
    "wcag22aa",
    "best-practice",
  ]);
  for (const s of JALI) if (await page.locator(s).count()) b = b.include(s);
  b = b.exclude(".jali-pane-content-inner");
  const { violations } = await b.analyze();
  return violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => n.target.join(" ")).slice(0, 4),
  }));
}

/**
 * Focus never leaves an open dialog. Chrome's Tab wraps inside it. Safari's Tab (WebKit's default) skips buttons and
 * links, so Jali's guard has to send focus back in whenever it would leave: Tab and Shift+Tab never leave, and
 * Option+Tab, which does reach buttons, reaches every one of the dialog's.
 */
async function focusStaysIn(page: Page, dialog: Locator, webkit: boolean, tabs: number) {
  const inside = () => dialog.evaluate((d) => d.contains(document.activeElement));
  const name = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return el?.tagName === "BUTTON"
        ? (el.getAttribute("aria-label") ?? el.textContent!.trim())
        : null;
    });
  for (let n = 0; n < tabs; n++) {
    await page.keyboard.press(n % 3 ? "Tab" : "Shift+Tab");
    // The guard puts focus back as the Tab lands: allow the task it runs in.
    await expect.poll(inside).toBe(true);
  }
  if (!webkit) return;
  const buttons = await dialog.evaluate((d) =>
    [...d.querySelectorAll("button:not(:disabled)")].map(
      (b) => b.getAttribute("aria-label") ?? b.textContent!.trim(),
    ),
  );
  const reached = new Set<string>();
  for (let n = 0; n < buttons.length * 3 + 6; n++) {
    await page.keyboard.press("Alt+Tab");
    await expect.poll(inside).toBe(true);
    const at = await name();
    if (at) reached.add(at);
  }
  expect([...reached].sort()).toEqual([...new Set(buttons)].sort());
  for (let n = 0; n < buttons.length * 3 + 6; n++) {
    await page.keyboard.press("Alt+Shift+Tab");
    await expect.poll(inside).toBe(true);
  }
}

test.describe("axe", () => {
  test("tab strips with a tucked tab, and the shelf", async ({ app, page }) => {
    await app.open();
    await app.tuck("rocket").click();
    await expect.poll(() => app.homeOf("rocket Sputnik 8K71PS")).not.toBeNull();
    await expect(page.locator('[role="tab"][data-tucked]')).toHaveCount(1);
    await expect(app.shelf()).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("a tab's menu, opened from the keyboard", async ({ app, page }) => {
    await app.open();
    await app.tuck("rocket").click();
    const t = page.locator('[role="tab"][data-tucked]');
    await t.focus();
    await page.keyboard.press("Shift+F10");
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitem").first()).toBeFocused();
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(t).toBeFocused();
  });

  test("the palette", async ({ app, page }) => {
    await app.open();
    await app.pane("launches").click({ position: { x: 100, y: 10 } });
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("the palette with nothing found: no option-less list item, and the empty state is a status", async ({
    app,
    page,
  }) => {
    await app.open();
    await app.pane("launches").click({ position: { x: 100, y: 10 } });
    await page.keyboard.press("ControlOrMeta+k");
    const input = page.getByRole("combobox");
    await input.fill("zzzz nothing matches this");
    await expect(page.getByRole("status").filter({ hasText: /zzzz/ })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("Settings: Tab stays inside, and Esc gives focus back to what opened it", async ({
    app,
    page,
    browserName,
  }) => {
    await app.open();
    const opener = page.getByRole("button", { name: "Settings" });
    // The host's own Settings button opens it: Safari gives that button no focus on a click, so what Esc returns focus
    // to is the element the press landed on.
    await opener.click();
    const dialog = page.getByRole("dialog", { name: "Settings" });
    await expect(dialog).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await focusStaysIn(page, dialog, browserName === "webkit", 12);
    // Behind it, the workspace is inert.
    expect(await page.locator("[data-jali]").evaluate((r) => (r as HTMLElement).inert)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("the discard question: Tab stays inside, and Keep editing gives focus back", async ({
    app,
    page,
    browserName,
  }) => {
    await app.open();
    await app.preset("Query + chart + inspector");
    await expect(app.grid("query")).toBeVisible({ timeout: 20_000 });
    await app.pane("query").getByRole("textbox", { name: "SQL" }).fill("SELECT 1 AS one");
    const close = app.pane("query").getByRole("button", { name: /^Close / });
    await close.click();
    const dialog = page.getByRole("alertdialog", { name: "Discard unsaved changes?" });
    await expect(dialog).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await focusStaysIn(page, dialog, browserName === "webkit", 6);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(close).toBeFocused();
  });

  test("a curated page's tabs", async ({ app, page }) => {
    await app.open({ path: review("?page=loan-review&item=4&tab=borrower") });
    await expect(page.getByRole("tablist", { name: "Loan review views" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("the check catches a control nested in a tab", async ({ app, page }) => {
    await app.open();
    await app.tuck("rocket").click();
    await expect(page.locator('[role="tab"][data-tucked]')).toHaveCount(1);
    await page.evaluate(() => {
      const tab = document.querySelector('[data-jali] [role="tab"]')!;
      const b = document.createElement("button");
      b.textContent = "Nested";
      tab.append(b);
    });
    expect((await axe(page)).map((v) => v.id)).toContain("nested-interactive");
  });
});
