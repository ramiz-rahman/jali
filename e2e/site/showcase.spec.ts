/**
 * Every link on the Examples page opens its app in the state it promises (apps/docs/src/examples/data.ts): the app
 * loads from its folder with its panes and no error, a preset link opens that preset, and each "How it works" page
 * is there. The hosted apps and the page's apps are the same six.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { COMMUNITY, EXAMPLES, appPage, appPath, demoPath } from "../../apps/docs/src/examples/data";

const site = JSON.parse(readFileSync(new URL("../../site/site.json", import.meta.url), "utf8")) as {
  examples: { name: string }[];
};

test("the site hosts exactly the apps the Examples page shows", () => {
  expect(site.examples.map((e) => e.name).sort()).toEqual(EXAMPLES.map((a) => a.id).sort());
});

for (const app of EXAMPLES)
  for (const show of app.shows)
    test(`${app.name}: "${show.title}" opens ${show.link}`, async ({ page, baseURL }) => {
      const problems: string[] = [];
      page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
      page.on("response", (r) => {
        if (r.url().startsWith(baseURL!) && r.status() >= 400)
          problems.push(`${r.status()} ${r.url()}`);
      });
      await page.goto(appPath(app.id, show.link));
      await expect(page.locator("section[data-pane]").first()).toBeVisible({ timeout: 30_000 });
      const preset = new URLSearchParams(show.link).get("preset");
      // The preset the link names is the one the app opened: it is still in the address once the panes are there.
      if (preset) await expect(page).toHaveURL(new RegExp(`[?&]preset=${preset}(&|$)`));
      expect(problems).toEqual([]);
    });

test('every "How it works" page on the Examples page is there', async ({ request }) => {
  const pages = [...new Set(EXAMPLES.flatMap((a) => a.shows.map((s) => s.learn).filter(Boolean)))];
  for (const path of pages) expect((await request.get(path!)).status(), path).toBe(200);
});

test("each app has its page, and the overview still answers the old one-page addresses (/examples#trips)", async ({
  page,
}) => {
  for (const app of EXAMPLES) {
    await page.goto(appPage(app.id));
    await expect(page.getByRole("heading", { level: 1, name: app.name })).toBeVisible();
    await expect(page.getByRole("link", { name: `Open ${app.name}` }).first()).toBeVisible();
  }
  await page.goto("/examples");
  for (const app of EXAMPLES)
    await expect(page.locator(`[id="${app.id}"] a[href="${appPage(app.id)}"]`)).toHaveCount(1);
});

test("an app from the community links to its maker's site, source and name, with its pictures", async ({
  page,
}) => {
  await page.goto("/examples");
  for (const app of COMMUNITY) {
    const card = page.locator(`[id="${app.id}"]`);
    const link = (name: string) => card.getByRole("link", { name, exact: true });
    await expect(link(`Open ${app.name}`)).toHaveAttribute("href", app.url);
    await expect(link(`By ${app.maker.name}`)).toHaveAttribute("href", app.maker.url);
    await expect(link(`Source of ${app.name}`)).toHaveAttribute("href", app.source);
    await card.scrollIntoViewIfNeeded();
    for (const img of await card.locator("img:visible").all())
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
  }
});

test("gallery links open and share the pictured layouts on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copiedUrl = text;
        },
      },
    });
  });
  await page.goto("/examples");
  for (const app of EXAMPLES) {
    const card = page.locator(`[id="${app.id}"]`);
    const path = demoPath(app);
    await expect(card.getByRole("link", { name: `Open ${app.name}` })).toHaveAttribute(
      "href",
      path,
    );
    await expect(card.locator('img[data-screen="phone"]:visible')).toHaveCount(1);
    await card.getByRole("button", { name: `Copy link to ${app.name}` }).click();
    await expect(page.locator("body")).toHaveAttribute(
      "data-copied-url",
      new URL(path, page.url()).href,
    );
  }
});
