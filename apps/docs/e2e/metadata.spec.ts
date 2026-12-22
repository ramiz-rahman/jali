import { expect, test } from "@playwright/test";

test.use({ javaScriptEnabled: false });

test("static search metadata connects the React guide to the same library as the home page", async ({
  page,
}) => {
  const graph = async () => {
    const text = await page.locator('script[type="application/ld+json"]').innerText();
    return JSON.parse(text)["@graph"] as Record<string, unknown>[];
  };
  await page.goto("/");
  const home = await graph();
  const library = home.find((node) => node["@type"] === "SoftwareSourceCode");
  expect(library).toMatchObject({
    "@id": expect.stringMatching(/#library$/),
    alternateName: "jali-layout",
    sameAs: "https://www.npmjs.com/package/jali-layout",
  });
  expect(home.find((node) => node["@type"] === "WebSite")?.about).toEqual({
    "@id": library?.["@id"],
  });

  await page.goto("/get-started/quickstart");
  await expect(page).toHaveTitle(/React.*Jali/);
  const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
  expect(canonical).toMatch(/\/get-started\/quickstart$/);
  const nodes = await graph();
  expect(nodes.find((node) => node["@type"] === "TechArticle")).toMatchObject({
    about: { "@id": library?.["@id"] },
    headline: await page.locator("h1").innerText(),
    description: await page.locator('meta[name="description"]').getAttribute("content"),
    mainEntityOfPage: canonical,
  });
  expect(nodes.some((node) => node["@type"] === "BreadcrumbList")).toBe(true);
  await page.goto("/404.html");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(
    page.locator('script[type="application/ld+json"], link[rel="canonical"]'),
  ).toHaveCount(0);
});

test("link previews share the published 1280 by 640 card", async ({ page, request }) => {
  await page.goto("/");
  const image = await page.locator('meta[property="og:image"]').getAttribute("content");
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", image!);
  const card = await request.get(new URL(image!).pathname);
  expect(card.headers()["content-type"]).toContain("image/png");
  const bytes = await card.body();
  // PNG's IHDR stores the pixel dimensions at byte offsets 16 and 20.
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1280, 640]);
  for (const [key, offset] of [
    ["width", 16],
    ["height", 20],
  ] as const) {
    await expect(page.locator(`meta[property="og:image:${key}"]`)).toHaveAttribute(
      "content",
      String(bytes.readUInt32BE(offset)),
    );
  }
});
