import { test, expect } from "./fixtures/app";
import { layout, linkTo, pane as node, rec, row, tbl } from "./fixtures/layouts";

/** Linked selection: launches (list) → launch (detail opened from a row) follows the list's selection. */
test.describe("A list's detail follows its selection", () => {
  test("J/K update the detail after the selection rests; in place; the URL is replaced, not pushed", async ({
    app,
    page,
  }) => {
    await app.open();
    await expect(app.heading("launch")).toHaveText("launch 1957 ALP");
    await app.row("launches", /^1957-F01\b/).click();
    await expect(app.heading("launch")).toHaveText("launch 1957-F01");
    const before = await app.snap();
    const entries = await page.evaluate(() => history.length);

    await page.keyboard.press("j");
    await page.keyboard.press("j");
    await expect(app.heading("launch")).toHaveText("launch 1958 BET");
    await expect(app.pane("launch")).toHaveAttribute("data-kind", "record");
    // Same slot, same size; focus stays in the list; no history entries for rows passed through.
    await app.expectSnap(before, "follow is a swap");
    await expect(app.pane("launches")).toHaveAttribute("data-focused", "true");
    expect(await page.evaluate(() => history.length)).toBe(entries);
    // The link names the order now shown (the layout in ?l= is base64url JSON), not merely any "5" in the URL.
    await expect
      .poll(() => page.evaluate(linkLayout))
      .toMatch(/"record",\{"table":"launches","id":"1958 BET"\}/);
    await app.recordAnnouncements();
    await page.keyboard.press("k");
    await expect(app.heading("launch")).toHaveText("launch 1958 ALP");
    // The launch's own detail (its rocket) follows in the same moment and may replace the live region right after it.
    await expect
      .poll(() => app.announcements())
      .toContainEqual(expect.stringMatching(/^Showing launch 1958 ALP\b/));
  });

  test("a narrow detail keeps its title: the follow control drops its word, idle header buttons take no room (findings 29, 39)", async ({
    app,
    page,
  }) => {
    // A detail with a short title, "site CC", following the launch sites: at 230px its title fits whole once the
    // header has given way. (A longer title may be cut short, as long as a few characters show: header-width.ts.)
    await app.open({
      path: linkTo(
        layout(
          row("r", [
            node("sites", tbl("sites")),
            node("site", rec("sites", "CC"), { linkedTo: "sites", follows: true }),
          ]),
        ),
      ),
    });
    await expect(app.heading("site")).toHaveText("site CC");
    await page.addStyleTag({ content: 'section[data-pane="site"] { width: 230px !important; }' });
    const pane = app.pane("site");
    await expect(pane.locator(".jali-follow-toggle span")).toBeHidden();
    await expect(pane.locator(".jali-follow-toggle")).toBeVisible();
    await expect(pane.locator(".jali-act-zoom")).toBeHidden();
    const h2 = pane.locator("h2");
    expect(await h2.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    // Focused, the buttons would cut the title short at this width, so they wait in the pane's menu instead.
    await pane.click({ position: { x: 100, y: 120 } });
    await expect(pane.locator(".jali-pane-header")).toHaveAttribute("data-narrow", "actions");
    expect(await h2.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await pane.locator('.jali-pane-action[data-action="menu"]').click();
    await expect(page.getByRole("menuitem", { name: /Maximi[sz]e/ })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("holding J doesn't follow every row: only where the selection rests", async ({
    app,
    page,
  }) => {
    await app.open();
    await app.row("launches", /^1957 ALP\b/).click();
    await app.recordAnnouncements();
    for (let i = 0; i < 6; i++) await page.keyboard.press("j");
    await expect(app.heading("launch")).toHaveText("launch 1958 EPS");
    const shown = (await app.announcements()).filter((m) => m.startsWith("Showing launch"));
    expect(shown.length).toBeLessThan(6);
  });

  test("⌥↵ on the row the detail shows keeps it there; the next ⌥↵ opens a new follower; a kept detail stays", async ({
    app,
    page,
  }) => {
    await app.open();
    // Room for a fourth pane: close the rocket record.
    await app
      .pane("rocket")
      .getByRole("button", { name: /^Close/ })
      .click();
    // One toggle naming what the pane does: Following, then Kept.
    const keep = app.pane("launch").locator(".jali-follow-toggle");
    await expect(keep).toHaveAttribute("data-follow", "following");
    await expect(keep).toHaveAccessibleName("Following launches");
    await app.row("launches", /^1957 BET\b/).click();
    await expect(app.heading("launch")).toHaveText("launch 1957 BET");
    // The live region reads what is said within 30ms as one announcement (root/Announcer.tsx in @jali/react). The detail shows
    // launch 1957 BET as the follow is said, so a ⌥↵ pressed at once was read with it: "Showing launch 1957 BET launch 1957 BET kept", about
    // one run in 20. Wait until the follow has been said on its own.
    await expect(app.announcer()).toHaveText("Showing launch 1957 BET");

    // ⌥↵ on the row it shows: that detail is kept in place, no copy opens.
    const count = await app.visibleCount();
    await page.keyboard.press("Alt+Enter");
    await expect(keep).toHaveAttribute("data-follow", "kept");
    await expect(keep).toHaveAccessibleName("Kept");
    await expect(app.announcer()).toHaveText(/^launch 1957 BET kept/);
    expect(await app.visibleCount()).toBe(count);

    // Browse on: the kept detail stays; ⌥↵ makes a new follower that follows from here.
    await page.keyboard.press("j");
    await page.waitForTimeout(400);
    await expect(app.heading("launch")).toHaveText("launch 1957 BET");
    await page.keyboard.press("Alt+Enter");
    await expect.poll(() => app.visibleCount()).toBe(count + 1);
    const follower = page
      .locator('section[data-pane][data-kind="record"]')
      .filter({ has: page.locator('.jali-follow-toggle[data-follow="following"]') });
    await expect(follower.getByRole("heading", { level: 2 })).toHaveText("launch 1957-F01");
    await page.keyboard.press("j");
    await expect(follower.getByRole("heading", { level: 2 })).toHaveText("launch 1958 ALP");
    await expect(app.heading("launch")).toHaveText("launch 1957 BET");
  });

  test("Space shows the row in the detail when one follows; without one, the peek sheet", async ({
    app,
    page,
  }) => {
    await app.open();
    await app.row("launches", /^1958 DEL\b/).click();
    await page.keyboard.press("Space");
    await expect(app.heading("launch")).toHaveText("launch 1958 DEL");
    await expect(app.peek()).toBeHidden();

    await app
      .pane("launch")
      .getByRole("button", { name: /^Close/ })
      .click();
    await app.grid("launches").focus();
    await page.keyboard.press("Space");
    await expect(app.peek()).toBeVisible();
    await expect(app.peek()).toContainText("launch 1958 DEL");
  });

  test("a row filtered out of the list stays in the detail, with a note; clearing the filter selects it again", async ({
    app,
  }) => {
    await app.open();
    await app.row("launches", /^1957-F01\b/).click();
    await expect(app.heading("launch")).toHaveText("launch 1957-F01");
    const filter = app.pane("launches").getByRole("textbox", { name: "Filter id" });
    // A few launches of late 2026, which 1957-F01 is not one of.
    await filter.fill("2026-26");
    await filter.press("Enter");
    const note = app.pane("launch").getByRole("note");
    await expect(note).toHaveText("Not in the current results of launches");
    await expect(app.heading("launch")).toHaveText("launch 1957-F01");
    await app.pane("launches").getByRole("button", { name: "Clear" }).click();
    await expect(note).toBeHidden();
    await expect(app.pane("launches").getByRole("row", { selected: true })).toHaveAttribute(
      "aria-rowindex",
      "4",
    );
  });
});

/** The layout in the address's `?l=` link, as JSON text ("" when there is none). Runs in the page. */
function linkLayout(): string {
  const l = new URLSearchParams(location.search).get("l") ?? "";
  const b64 = l
    .slice(l.indexOf(".") + 1)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  } catch {
    return "";
  }
}
