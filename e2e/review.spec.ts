import { test, expect, review, type App } from "./fixtures/app";
import type { Page } from "@playwright/test";

/**
 * The curated loan review: a queue, the application's header and its tabs. Single (default) shows one view; Split view
 * lets the tabs be dragged into split layouts. Links peek in Single and open beside in Split view.
 */
const at = (tab: string, item = 4) => review(`?page=loan-review&item=${item}&tab=${tab}`);
const pageTab = (page: Page, name: string) =>
  page.getByRole("tablist", { name: "Loan review views" }).getByRole("tab", { name, exact: true });
const mode = (page: Page, name: "Single" | "Split view") =>
  page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name });
const investigation = (page: Page) => page.getByRole("group", { name: "Opened panes" });
const opened = (page: Page) => page.locator('section[data-origin="opened"]');
const propertyLink = (app: App, from: string) =>
  app.pane(from).locator('button[data-ref="properties 4"]');
/** A link from one view to another view's object (Property is a view on this page). */
const link = (app: App, from: string, ref: string) =>
  app.pane(from).locator(`button[data-ref="${ref}"]`);
/** A link to an object that is no view on this page: following it opens a pane. */
const openLink = (app: App) => link(app, "borrower", "loan_applications borrower_id=4");

async function dragTab(page: Page, name: string, to: { x: number; y: number }) {
  const b = (await pageTab(page, name).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 10, b.y + b.height + 20, { steps: 3 });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}
const rightEdge = async (app: App, id: string) => {
  const r = (await app.pane(id).boundingBox())!;
  return { x: r.x + r.width - 20, y: r.y + r.height / 2 };
};

test.describe("Loan review: Single (default)", () => {
  test("one view at a time, chosen from the tabs; the tabs name it, so the pane has no visible header", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await expect(mode(page, "Single")).toHaveAttribute("aria-checked", "true");
    expect(await app.visibleIds()).toEqual(["application"]);
    await expect(pageTab(page, "Application")).toHaveAttribute("aria-selected", "true");
    // Visually hidden, kept for assistive tech: clipped to nothing, 1px tall (WebKit counts it as in the viewport).
    expect((await app.header("application").boundingBox())!.height).toBeLessThanOrEqual(1);
    await pageTab(page, "Borrower").click();
    expect(await app.visibleIds()).toEqual(["borrower"]);
    await expect(page).toHaveURL(/tab=borrower/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("David & Priya Patel");
  });

  test("Overview is the designed page: each section leads to its tab", async ({ app, page }) => {
    // Application 6 has a mortgage with us; a new customer's Overview has no such card.
    await app.open({ path: at("application", 6), size: { width: 1440, height: 900 } });
    await pageTab(page, "Overview").click();
    const loans = app.pane("overview").getByRole("region", { name: "Mortgages with us" });
    await expect(loans).toContainText("11 of 12 payments on time");
    await loans.getByRole("button", { name: "Open Mortgages with us" }).click();
    expect(await app.visibleIds()).toEqual(["mortgages"]);
    await expect(pageTab(page, "Mortgages")).toHaveAttribute("aria-selected", "true");
  });

  test("a link peeks instead of opening beside, and the peek offers no Open beside", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("borrower"), size: { width: 1440, height: 900 } });
    await propertyLink(app, "borrower").click();
    await expect(app.peek()).toBeVisible();
    await expect(opened(page)).toHaveCount(0);
    await expect(app.peek().getByRole("button", { name: "Open beside" })).toHaveCount(0);
  });

  test("another application from the queue keeps the view; J/K move through the queue", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("borrower"), size: { width: 1440, height: 900 } });
    const queue = page.getByRole("listbox", { name: "Loan applications" });
    await queue.getByRole("option", { name: /Kevin O.Brien/ }).click();
    await expect(page).toHaveURL(/item=7&tab=borrower/);
    await expect(app.pane("borrower")).toContainText("Borrower #7");
    await queue.getByRole("option", { selected: true }).press("j");
    await expect(page).toHaveURL(/item=8/);
  });

  test("collapsing and expanding the queue keeps its focus, so J keeps moving", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("borrower"), size: { width: 1440, height: 900 } });
    const queue = page.getByRole("listbox", { name: "Loan applications" });
    await queue.getByRole("option", { name: /Kevin O.Brien/ }).click();
    await expect(page).toHaveURL(/item=7/);
    await page.keyboard.press("ControlOrMeta+b");
    await expect(queue.getByRole("option", { selected: true })).toBeFocused();
    await page.keyboard.press("j");
    await expect(page).toHaveURL(/item=8/);
    await page.keyboard.press("ControlOrMeta+b");
    await expect(queue.getByRole("option", { selected: true })).toBeFocused();
    await page.keyboard.press("j");
    await expect(page).not.toHaveURL(/item=8&/);
  });
});

test.describe("Loan review: Split view", () => {
  test("starts from Overview's sections as panes; Single and back restores the exact layout", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await pageTab(page, "Overview").click();
    await mode(page, "Split view").click();
    expect(await app.visibleIds()).toEqual(["application", "borrower", "mortgages"]);
    await expect(pageTab(page, "Application")).toHaveAttribute("data-state", "focused");
    await expect(pageTab(page, "Borrower")).toHaveAttribute("data-state", "shown");
    await expect(pageTab(page, "Property")).toHaveAttribute("data-state", "off");
    await expect(app.heading("borrower")).toHaveText("Borrower");
    const rects = await app.snap();
    await mode(page, "Single").click();
    expect(await app.visibleIds()).toEqual(["application"]);
    await mode(page, "Split view").click();
    expect(await app.snap()).toEqual(rects);
  });

  test("a tab click never moves a pane or a tab: on screen it focuses, off screen it takes the place of the view in use", async ({
    app,
    page,
  }) => {
    const breaches: string[] = [];
    page.on("console", (m) => m.text().startsWith("Layout stability") && breaches.push(m.text()));
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    const rects = async () =>
      (
        await page.locator("section[data-pane]:visible").evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect();
            return `${r.x},${r.y},${r.width},${r.height}`;
          }),
        )
      ).sort();
    const tabsAt = () =>
      page
        .locator(".jali-page-tab")
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
    const before = await rects(),
      tabs = await tabsAt();
    const borrower = await app.pane("borrower").boundingBox();
    await pageTab(page, "Borrower").click();
    await expect(pageTab(page, "Borrower")).toHaveAttribute("data-state", "focused");
    await pageTab(page, "Property").click();
    await expect(app.pane("property")).toBeVisible();
    expect(await app.pane("property").boundingBox()).toEqual(borrower);
    await expect(pageTab(page, "Borrower")).toHaveAttribute("data-state", "off");
    await pageTab(page, "Overview").click();
    await pageTab(page, "Application").click();
    expect(await rects()).toEqual(before);
    expect(await tabsAt()).toEqual(tabs);
    expect(breaches).toEqual([]);
  });

  test("drag a tab to place that view; close it and it goes back to the tabs; ⌥-click opens beside", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    await dragTab(page, "Property", await rightEdge(app, "application"));
    expect(await app.visibleIds()).toEqual(["application", "property", "borrower", "mortgages"]);
    await expect(pageTab(page, "Property")).toHaveAttribute("data-state", "focused");
    await app.pane("property").getByRole("button", { name: "Close Property" }).click();
    await expect(app.pane("property")).toBeHidden();
    await expect(pageTab(page, "Property")).toHaveAttribute("data-state", "off");
    await expect(app.announcer()).toContainText("Property closed · it's still in the tabs");
    // ⌥-click: beside the view in use.
    await app.header("application").click({ position: { x: 300, y: 20 } });
    await pageTab(page, "Loan officer").click({ modifiers: ["Alt"] });
    const ids = await app.visibleIds();
    expect(ids.indexOf("officer")).toBe(ids.indexOf("application") + 1);
  });

  test("a view dropped in a pane's centre joins it as a tab: both views are listed, neither replaced", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    const to = (await app.pane("application").boundingBox())!;
    await dragTab(page, "Loan officer", { x: to.x + to.width / 2, y: to.y + to.height / 2 });
    const strip = app.pane("officer").getByRole("tablist");
    await expect(strip.getByRole("tab")).toHaveText(["Application", "Loan officer"]);
    await strip.getByRole("tab", { name: "Application" }).click();
    await expect(app.pane("application")).toBeVisible();
    await expect(pageTab(page, "Loan officer")).toHaveAttribute("data-state", "behind");
  });

  test("dragging a tab across the panes selects no text in them", async ({ app, page }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    const selected = () => page.evaluate(() => window.getSelection()?.toString() ?? "");
    const b = (await pageTab(page, "Loan officer").boundingBox())!;
    const to = (await app.pane("application").boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 40, to.y + 40, { steps: 8 });
    await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 12 });
    expect(await selected()).toBe("");
    await page.mouse.up();
    expect(await selected()).toBe("");
  });

  test("a tab dragged onto the focused view rings only the drop, not the view's focus too", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    await app.pane("application").click();
    await expect(app.pane("application")).toHaveClass(/is-focused/);
    const b = (await pageTab(page, "Property").boundingBox())!;
    const to = (await app.pane("application").boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await expect(page.locator(".jali-drop-indicator")).toBeVisible();
    const target = app.pane("application");
    expect(await target.evaluate((e) => getComputedStyle(e).boxShadow)).toBe("none");
    await page.keyboard.press("Escape");
    expect(await target.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe("none");
    await page.mouse.up();
  });

  test("dragging a tab out of Single switches to Split view with both views", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await dragTab(page, "Mortgages", await rightEdge(app, "application"));
    await expect(mode(page, "Split view")).toHaveAttribute("aria-checked", "true");
    const ids = await app.visibleIds();
    expect(ids).toContain("application");
    expect(ids).toContain("mortgages");
  });

  test("a link opens beside the layout, marked as opened; Back to review restores every rect; ⌘K ⌘Z reopens", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1920, height: 1000 } });
    await mode(page, "Split view").click();
    const rects = await app.snap();
    await openLink(app).click();
    await expect(opened(page)).toHaveCount(1);
    await expect(opened(page).locator(".jali-badge-opened")).toHaveText("Opened");
    expect((await app.visibleIds()).at(-1)).toBe(await opened(page).getAttribute("data-pane"));
    await expect(investigation(page)).toContainText("1 opened");
    await investigation(page).getByRole("button", { name: "Back to Loan review" }).click();
    await expect(opened(page)).toHaveCount(0);
    expect(await app.snap()).toEqual(rects);
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(opened(page)).toHaveCount(1);
  });

  test("another application swaps every view in place and closes the investigation", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1920, height: 1000 } });
    await mode(page, "Split view").click();
    await openLink(app).click();
    await expect(investigation(page)).toBeVisible();
    await page
      .getByRole("listbox", { name: "Loan applications" })
      .getByRole("option", { name: /Kevin O.Brien/ })
      .click();
    await expect(app.pane("application").locator(".jali-pane-sub")).toHaveText("Application #7");
    await expect(app.pane("borrower").locator(".jali-pane-sub")).toHaveText("Borrower #7");
    await expect(opened(page)).toHaveCount(0);
  });
});

test.describe("Loan review: roles and what a link carries", () => {
  test("a processor (`?role=processor`) may use Split view, but links peek and open nothing", async ({
    app,
    page,
  }) => {
    await app.open({
      path: `${at("application")}&role=processor`,
      size: { width: 1440, height: 900 },
    });
    await mode(page, "Split view").click();
    await expect(mode(page, "Split view")).toHaveAttribute("aria-checked", "true");
    await pageTab(page, "Borrower").click();
    await openLink(app).click();
    await expect(app.peek()).toBeVisible();
    await expect(opened(page)).toHaveCount(0);
    // The peek offers no way to keep it beside: that would open a pane.
    await expect(app.peek().getByRole("button", { name: "Open beside" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // The demo's own switch goes to the underwriter's address, where the same link opens a pane.
    await page.getByRole("link", { name: "Switch to underwriter" }).click();
    await expect(page).toHaveURL(/role=underwriter/);
    await expect(mode(page, "Split view")).toHaveAttribute("aria-checked", "true", {
      timeout: 15_000,
    });
    await openLink(app).click();
    await expect(opened(page)).toHaveCount(1);
  });

  test("the mode and layout stay with the person; a link carries the item, the view and opened panes", async ({
    app,
    page,
    browser,
  }) => {
    await app.open({ path: at("application"), size: { width: 1920, height: 1000 } });
    await mode(page, "Split view").click();
    await dragTab(page, "Property", await rightEdge(app, "application"));
    await page.reload();
    await expect(mode(page, "Split view")).toHaveAttribute("aria-checked", "true", {
      timeout: 20_000,
    });
    await expect(app.pane("property")).toBeVisible();

    await openLink(app).click();
    const url = page.url();
    expect(url).not.toContain("l=");
    expect(url).toContain("open=");

    // Someone else: the same application and opened pane, in the designed layout (not this person's).
    const other = await browser.newContext({ viewport: { width: 1920, height: 1000 } });
    const p2 = await other.newPage();
    await p2.goto(url);
    await expect(p2.locator('section[data-origin="opened"]')).toHaveCount(1, { timeout: 20_000 });
    await expect(p2.locator('section[data-pane="property"]')).toBeHidden();
    await expect(p2.locator('section[data-pane="application"] .jali-pane-sub')).toHaveText(
      "Application #4",
    );
    // Without opened panes, a link opens in the reader's own mode (Single by default).
    await p2.goto(at("mortgages"));
    await expect(
      p2.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: "Single" }),
    ).toHaveAttribute("aria-checked", "true", { timeout: 20_000 });
    await expect(p2.locator('section[data-pane="mortgages"]')).toBeVisible();
    await other.close();

    // Reset drops this person's layout; the investigation stays.
    await page.getByRole("button", { name: "Reset layout to its design" }).click();
    await expect(app.pane("property")).toBeHidden();
    await expect(opened(page)).toHaveCount(1);
  });
});

test.describe("Loan review: design polish", () => {
  test("Single offers no pane controls (nothing invisible to tab to); the status bar speaks in views", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await expect(page.locator(".jali-pane-actions")).toHaveCount(0);
    await expect(page.getByTestId("fetch-stats")).toHaveCount(0);
    await expect(app.statusMain()).toHaveText("1 view on screen · Focus: Application");
    await page.getByRole("radio", { name: "Split view" }).click();
    await expect(page.locator(".jali-pane-actions").first()).toBeVisible();
    await expect(app.statusMain()).toContainText("views on screen");
    await expect(app.statusMain()).not.toContainText("hidden");
  });

  test("page tab marks differ without changing a tab's width; dividers read naturally", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    const widths = async () =>
      page
        .locator(".jali-page-tab")
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    const before = await widths();
    await page.getByRole("radio", { name: "Split view" }).click();
    expect(await widths()).toEqual(before);
    const mark = (state: string) =>
      page
        .locator(`.jali-page-tab[data-state="${state}"]`)
        .first()
        .evaluate((e) => {
          const c = getComputedStyle(e);
          return `${c.borderBottomStyle} ${c.borderBottomColor}`;
        });
    const marks = [await mark("focused"), await mark("shown"), await mark("off")];
    expect(new Set(marks).size).toBe(3);
    for (const l of await page
      .getByRole("separator")
      .evaluateAll((e) => e.map((x) => x.getAttribute("aria-label"))))
      expect(l).toMatch(/^Resize between .+ and .+$/);
  });

  test("at 390px the queue opens from the header, and there is no pane switcher under the tabs", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 390, height: 844 } });
    await expect(page.locator(".jali-switcher")).toHaveCount(0);
    await page.getByRole("button", { name: /waiting/ }).click();
    // The sheet covers the screen, not just the header it opens from.
    const sheet = await page.getByRole("dialog", { name: "Queue" }).boundingBox();
    expect(sheet).toMatchObject({ x: 0, y: 0, width: 390, height: 844 });
    await page.getByRole("dialog", { name: "Queue" }).getByRole("option").nth(2).click();
    await expect(page.getByRole("dialog", { name: "Queue" })).toHaveCount(0);
    await expect(page).toHaveURL(/item=3/);
  });

  test("a card's table sizes its columns to its own card, never overflowing when the pane resizes", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("officer"), size: { width: 1495, height: 835 } });
    const table = app.pane("officer").getByRole("table", { name: "Applications in underwriting" });
    await expect(table).toBeVisible();

    const read = () =>
      table.evaluate((t) => {
        const wrap = t.parentElement as HTMLElement;
        const card = t.closest(".rv-sec") as HTMLElement;
        const tr = t.getBoundingClientRect();
        const wr = wrap.getBoundingClientRect();
        const cr = card.getBoundingClientRect();
        const cols = [...t.querySelectorAll("thead th")]
          .filter((th) => getComputedStyle(th).display !== "none")
          .map((th) => th.textContent.trim());
        return {
          wrapOverflow: wr.right - cr.right,
          tableOverflow: tr.right - cr.right,
          scrollOverflow: wrap.scrollWidth - wrap.clientWidth,
          cols,
        };
      });

    // Wide card (>= 720px): all 6 columns fit inside the card.
    const wide = await read();
    expect(wide.cols).toEqual(["Borrower", "Program", "Purpose", "Amount", "Submitted", "Status"]);
    expect(wide.tableOverflow).toBeLessThanOrEqual(1);
    expect(wide.scrollOverflow).toBeLessThanOrEqual(1);

    // Two-column pane (~800px) where the side column squeezes the main card below 520px (#220):
    // priority-2 and priority-3 columns drop instead of overflowing the card.
    await page.setViewportSize({ width: 1100, height: 835 });
    await expect.poll(async () => (await read()).cols).toEqual(["Borrower", "Amount", "Status"]);
    const squeezed = await read();
    expect(squeezed.wrapOverflow).toBeLessThanOrEqual(1);
    expect(squeezed.tableOverflow).toBeLessThanOrEqual(1);
    expect(squeezed.scrollOverflow).toBeLessThanOrEqual(1);

    // Medium card (520–719px): priority-2 column returns, priority-3 stays in the brief.
    await page.setViewportSize({ width: 1300, height: 835 });
    await expect
      .poll(async () => (await read()).cols)
      .toEqual(["Borrower", "Program", "Amount", "Status"]);
    const medium = await read();
    expect(medium.tableOverflow).toBeLessThanOrEqual(1);
    expect(medium.scrollOverflow).toBeLessThanOrEqual(1);

    // Narrow mobile width: table stays contained within its card bounds.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => (await read()).cols).toEqual(["Borrower", "Amount", "Status"]);
    const narrow = await read();
    expect(narrow.wrapOverflow).toBeLessThanOrEqual(1);
    expect(narrow.tableOverflow).toBeLessThanOrEqual(1);
  });
});

test.describe("Loan review: following links and placing views at 1440", () => {
  test("a link to a view already on the page goes to that view: no copy opens", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    const rects = await app.snap();
    await link(app, "application", "borrowers 4").click();
    await expect(pageTab(page, "Borrower")).toHaveAttribute("data-state", "focused");
    await expect(app.announcer()).toContainText("Already open: focused Borrower");
    await expect(opened(page)).toHaveCount(0);
    expect(await app.snap()).toEqual(rects);
    // The reviewer's path: Overview and Loan officer ⌥-clicked in, so Borrower went back to the tabs.
    await pageTab(page, "Application").click();
    await pageTab(page, "Overview").click({ modifiers: ["Alt"] });
    await pageTab(page, "Loan officer").click({ modifiers: ["Alt"] });
    expect(await app.visibleIds()).toEqual(["application", "overview", "officer"]);
    await expect(pageTab(page, "Borrower")).toHaveAttribute("data-state", "off");
    await link(app, "application", "borrowers 4").click();
    await expect(opened(page)).toHaveCount(0);
    await expect(app.announcer()).toContainText("Borrower is already a view on this page");
    // It opens beside the pane the link is in; that pane stays, nothing folds into a tab group.
    expect(await app.visibleIds()).toContain("application");
    expect(await app.visibleIds()).toContain("borrower");
    await expect(
      page.locator('[role="tablist"]:not([aria-label="Loan review views"])'),
    ).toHaveCount(0);
  });

  test("an opened pane never pushes the person's views aside: short of room it opens as the shown tab", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    await pageTab(page, "Property").click({ modifiers: ["Alt"] });
    expect(await app.visibleIds()).toEqual(["application", "property", "borrower", "mortgages"]);
    const keep = async () =>
      Promise.all(["application", "property", "mortgages"].map((id) => app.pane(id).boundingBox()));
    const before = await keep();
    await openLink(app).click();
    await expect(opened(page)).toHaveCount(1);
    await expect(opened(page)).toBeVisible();
    // Every view the person placed stays, at its rect; the opened pane is Borrower's shown tab, in Borrower's slot.
    expect(await app.visibleIds()).toEqual([
      "application",
      "property",
      (await opened(page).getAttribute("data-pane"))!,
      "mortgages",
    ]);
    expect(await keep()).toEqual(before);
    await expect(app.announcer()).toContainText("opened as a tab: not enough room beside Borrower");
    await expect(pageTab(page, "Borrower")).toHaveAttribute("data-state", "behind");
    // The pane's own tabs never repeat a page tab: Borrower is reached from the page tabs.
    const inPane = page.locator('[role="tablist"]:not([aria-label="Loan review views"])');
    await expect(inPane.getByRole("tab", { name: /Borrower/ })).toHaveCount(0);
    await pageTab(page, "Borrower").click();
    await expect(pageTab(page, "Borrower")).toHaveAttribute("data-state", "focused");
  });

  test("holding ⌥ over a tab previews exactly what ⌥-click does: the new view and every view that moves", async ({
    app,
    page,
  }) => {
    await app.open({ path: at("application"), size: { width: 1440, height: 900 } });
    await mode(page, "Split view").click();
    await pageTab(page, "Overview").click({ modifiers: ["Alt"] });
    for (const name of ["Loan officer", "Property"]) {
      const role = (await pageTab(page, name).getAttribute("data-role"))!;
      await pageTab(page, name).hover();
      await page.keyboard.down("Alt");
      const ghost = page.locator(`.jali-ghost[data-ghost="${role}"]`);
      await expect(ghost).toBeVisible();
      const preview = (await ghost.boundingBox())!;
      const moved = await page.locator(".jali-ghost-moved").evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return [
            (e as HTMLElement).dataset.ghost!,
            [r.x, r.y, r.width, r.height].map(Math.round),
          ] as const;
        }),
      );
      await pageTab(page, name).click();
      await page.keyboard.up("Alt");
      await expect(ghost).toHaveCount(0);
      const box = (await app.pane(role).boundingBox())!;
      for (const k of ["x", "y", "width", "height"] as const)
        expect(Math.abs(box[k] - preview[k]), `${name} ${k}`).toBeLessThanOrEqual(1);
      for (const [id, r] of moved) {
        const b = (await app.pane(id).boundingBox())!;
        expect([b.x, b.y, b.width, b.height].map(Math.round), `${id} moved as previewed`).toEqual(
          r,
        );
      }
    }
  });
});
