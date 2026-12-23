import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("every playground example runs with the bundled release", async ({ page }) => {
  await page.goto("/apps/playground/");
  const select = page.getByRole("combobox");
  await select.click();
  const examples = await page
    .getByRole("option")
    .evaluateAll((items) =>
      items.map((item) => ({ id: item.getAttribute("data-example")!, name: item.textContent })),
    );
  expect(examples.length).toBeGreaterThanOrEqual(13);
  await page.keyboard.press("Escape");
  for (const { id, name } of examples) {
    await page.goto("/apps/playground/?example=" + id);
    await expect(select).toHaveText(name);
    const frame = page.frameLocator("iframe");
    if (id === "test") await expect(frame.getByText("Passed")).toBeVisible();
    else {
      const pane = id === "lite" ? ".jali-lite-body" : "section[data-pane]:visible";
      await expect(frame.locator(pane).first(), id).toBeVisible();
    }
    await expect(frame.locator("#error"), id).toBeHidden();
  }
});

test("code can import every module and stylesheet the release publishes", async ({ page }) => {
  const manifest = readFileSync("apps/playground/node_modules/jali-release/package.json", "utf8");
  const { exports, version } = JSON.parse(manifest) as { exports: object; version: string };
  // Tailwind's stylesheet needs Tailwind, which the preview doesn't run.
  const entries = Object.keys(exports).filter((e) => !/package\.json|tailwind/.test(e));
  expect(entries).toContain("./docks");
  await page.goto("/apps/playground/");
  const editor = page.getByRole("textbox", { name: "main.tsx" });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText(
    entries.map((e) => `import "jali-layout${e.slice(1)}";`).join("\n") +
      `\ndocument.body.textContent = "Imported ${version}";`,
  );
  await expect(page.frameLocator("iframe").locator("body")).toHaveText("Imported " + version);
});

test("Lite, docks and floating panes work in the preview", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  const frame = page.frameLocator("iframe");

  await page.goto("/apps/playground/?example=lite");
  await frame.getByRole("tab", { name: "History" }).click();
  await expect(frame.getByRole("textbox", { name: "History" })).toHaveValue(/ferry scene/);
  await page.getByRole("button", { name: "Dark preview" }).click();
  await expect(frame.locator(".jali-lite")).toHaveCSS("color-scheme", "dark");

  await page.goto("/apps/playground/?example=docks");
  const comments = frame.getByRole("textbox", { name: "Comments" });
  await frame.getByRole("button", { name: "Open review" }).click();
  await expect(frame.getByRole("textbox", { name: "Review" })).toBeVisible();
  await expect(comments).toBeVisible();
  await frame.getByRole("button", { name: "Comments", exact: true }).click();
  await expect(comments).toBeHidden();

  await page.goto("/apps/playground/?example=floats");
  const draft = frame.getByRole("textbox", { name: "Draft" });
  await expect(draft).toBeVisible();
  const width = (await draft.boundingBox())!.width;
  await frame
    .getByRole("button", { name: /^Float/ })
    .last()
    .click();
  await expect(frame.getByRole("button", { name: /^Dock/ })).toBeVisible();
  await expect.poll(async () => (await draft.boundingBox())!.width).toBeGreaterThan(width);
});

test("the example menu supports keyboard and pointer selection", async ({ page }) => {
  await page.goto("/apps/playground/?example=golden-layout");
  const picker = page.getByRole("combobox", { name: "Example" });
  await expect(page.locator("select:visible")).toHaveCount(0);
  await picker.click();
  await expect(page.getByRole("listbox")).toBeVisible();
  const golden = page.getByRole("option", { name: "From Golden Layout" });
  await expect(page.getByRole("group", { name: "Migration" }).getByRole("option")).toHaveCount(4);
  await expect(golden).toBeInViewport();
  await expect(golden).toHaveAttribute("data-state", "checked");
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await picker.press("Enter");
  await page.keyboard.press("Home");
  await expect(page.getByRole("option", { name: "Travel journal" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/example=journal$/);
  await picker.click();
  await golden.click();
  await expect(page).toHaveURL(/example=golden-layout$/);
});

test.describe("phone example menu", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("switches examples by touch", async ({ page }) => {
    await page.goto("/apps/playground/");
    await page.getByRole("combobox", { name: "Example" }).tap();
    await page.getByRole("option", { name: "Open a note" }).tap();
    await expect(page).toHaveURL(/example=notes$/);
  });
});

test("the manuscript stays editable through theme and width changes", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/apps/playground/?example=golden-layout");
  const frame = page.frameLocator("iframe");
  const draft = frame.getByRole("textbox", { name: "Draft" });
  await expect(draft).toHaveValue(/last ferry/);
  await expect(frame.getByRole("textbox", { name: "Review" })).toHaveValue(/opening/);
  await draft.fill("A new opening");
  const pane = frame.locator(".jali-pane").first();
  await expect(pane).toHaveCSS("color-scheme", "light");
  await page.getByRole("button", { name: "Dark preview" }).click();
  await expect(pane).toHaveCSS("color-scheme", "dark");
  await page.getByRole("button", { name: "Phone width" }).click();
  await expect(draft).toHaveValue("A new opening");
  await page.getByRole("button", { name: "Use available width" }).click();
  await page.getByRole("button", { name: "Dark preview" }).click();
  await expect(pane).toHaveCSS("color-scheme", "light");
  await expect(draft).toHaveValue("A new opening");
});

test("edit, share for review, run and reset", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await page.goto("/get-started/quickstart");
  await page.getByRole("link", { name: "Edit in Playground" }).click();
  const preview = page.frameLocator("iframe");
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts");
  await preview.getByText("Open note 2").click();
  await expect(preview.getByText("Open note 3")).toBeVisible();
  const editor = page.getByRole("textbox", { name: "main.tsx" });
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText("const text: string = ;");
  await expect(preview.locator("#error")).toBeVisible();
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText('import "./app.css"; document.body.textContent = "Edited ✓";');
  await expect(preview.locator("body")).toHaveText("Edited ✓");
  await page.getByRole("tab", { name: "app.css" }).click();
  const css = page.getByRole("textbox", { name: "app.css" });
  await css.focus();
  await css.press("ControlOrMeta+a");
  await page.keyboard.insertText("body { color: purple; }");
  await expect(preview.locator("body")).toHaveCSS("color", "rgb(128, 0, 128)");
  await page.getByRole("button", { name: "Share" }).click();
  const url = await page.getByLabel("Share link").inputValue();
  const shared = await page.context().newPage();
  await shared.goto(url);
  await expect(shared.getByRole("button", { name: "Run" })).toBeVisible();
  await expect(shared.locator("iframe")).toHaveCount(0);
  await shared.getByRole("button", { name: "Run" }).click();
  await expect(shared.frameLocator("iframe").locator("body")).toHaveText("Edited ✓");
  shared.once("dialog", (dialog) => dialog.accept());
  await shared.getByRole("button", { name: "Reset" }).click();
  await expect(shared.frameLocator("iframe").getByText("Open note 2")).toBeVisible();
  const download = shared.waitForEvent("download");
  await shared.getByRole("button", { name: "Download ZIP" }).click();
  expect((await download).suggestedFilename()).toBe("jali-playground.zip");
  // A ZIP keeps its file names as text.
  const zip = readFileSync(await (await download).path(), "latin1");
  for (const file of ["src/main.tsx", "package.json", "tsconfig.json"]) expect(zip).toContain(file);
});

test("a phone opens on the preview, and code can't take the frame to another page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/apps/playground/");
  const preview = page.frameLocator("iframe");
  await expect(page.getByRole("tab", { name: "Preview", selected: true })).toBeVisible();
  await expect(preview.getByText("Open note 2")).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  const away: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/examples")) away.push(r.url());
  });
  const editor = page.getByRole("textbox", { name: "main.tsx" });
  const write = async (code: string) => {
    await editor.focus();
    await editor.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
  };
  const { origin } = new URL(page.url());
  await write(`document.body.textContent = "Leaving"; location.href = "${origin}/examples";`);
  await page.waitForTimeout(1500);
  expect(away).toEqual([]);
  await write('document.body.textContent = "Back ✓";');
  await expect(preview.locator("body")).toHaveText("Back ✓");
});

test("the divider resizes the preview and the files become tabs on a phone", async ({ page }) => {
  await page.goto("/apps/playground/");
  const frame = page.locator("iframe");
  await expect(frame).toBeVisible();
  const width = (await frame.boundingBox())!.width;
  const divider = page.getByRole("separator");
  await divider.press("ArrowRight");
  await expect.poll(async () => (await frame.boundingBox())!.width).toBeLessThan(width);
  await page.setViewportSize({ width: 390, height: 844 });
  const download = page.getByRole("button", { name: "Download ZIP" });
  await expect(download).toBeInViewport();
  await expect(download).toHaveCSS("background-image", /linear-gradient/);
  await page.getByRole("tab", { name: /Preview/ }).click();
  await expect(page.frameLocator("iframe").getByText("Open note 2")).toBeVisible();
  await page.getByRole("tab", { name: "main.tsx" }).click();
  await expect(page.getByRole("textbox", { name: "main.tsx" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("phone preview keeps open notes and the app stays usable in a narrow window", async ({
  page,
}) => {
  await page.goto("/apps/playground/");
  const frame = page.locator("iframe");
  const journal = page.frameLocator("iframe");
  await journal.getByRole("button", { name: "Open note 2" }).click();
  await expect(journal.getByRole("heading", { name: "Lake Bled" })).toBeVisible();
  await page.getByRole("button", { name: "Phone width" }).click();
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(390);
  await expect(journal.getByRole("tab", { name: /Field note 2/ })).toBeVisible();
  await page.getByRole("button", { name: "Use available width" }).click();
  await expect(journal.getByRole("heading", { name: "Lake Bled" })).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 320, height: 650 });
  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByRole("link", { name: "Built with Jali Lite" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Phone width" })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
