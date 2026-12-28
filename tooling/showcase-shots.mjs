/**
 * The Examples page's screenshots: each hosted app at its first showcase link or its `shot` (apps/docs/src/examples/data.ts), in
 * light and in dark, without the app's status line (the panes take its room), saved as WebP in
 * apps/docs/public/media/examples. Three sizes, each the shape of its frame's screen on the home page (devices.css):
 *
 *   - desktop: 1440 × 900 with twice the pixels (sharp on a high-density screen), <id>-<theme>.webp (MacBook Pro)
 *   - phone: 390 × 830, <id>-<theme>-phone.webp (iPhone 14 Pro)
 *
 * The three of an app are taken together with the clock held at one moment, so a live app (Markets' simulated
 * market) shows the same prices on both. The phone is shown small, so their own pixels are
 * sharp enough. An app that opens dark whatever the system says (`opens: "dark"`) has light ones only. Run it again
 * when an app's look changes; the files are committed.
 *
 *   node tooling/showcase-shots.mjs     (builds the site first; SITE_BUILT=1 uses the site/ already there)
 *   SIZES=phone node tooling/showcase-shots.mjs     (only that size)
 *   APPS=netrunner node tooling/showcase-shots.mjs     (only those apps)
 *   APPS=margin node tooling/showcase-shots.mjs     (a community app, by name only: it is shot on its maker's site)
 *
 * Needs `cwebp` (brew install webp).
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "apps/docs/public/media/examples");
const port = 5490;
const base = `http://localhost:${port}`;

if (process.env.SITE_BUILT !== "1")
  execFileSync("node", ["tooling/build-site.mjs"], { cwd: root, stdio: "inherit" });
const { COMMUNITY, EXAMPLES, demoPath } = await import(
  join(root, "apps/docs/src/examples/data.ts")
);

const server = spawn("node", ["tooling/serve-site.mjs", `--port=${port}`], { cwd: root });
await new Promise((ok) => server.stdout.once("data", ok));
mkdirSync(out, { recursive: true });

const SIZES = [
  { name: "desktop", suffix: "", viewport: { width: 1440, height: 900 }, scale: 2, mobile: false },
  {
    name: "phone",
    suffix: "-phone",
    viewport: { width: 390, height: 830 },
    scale: 1,
    mobile: true,
  },
].filter((s) => !process.env.SIZES || process.env.SIZES.split(",").includes(s.name));

// A weekday's afternoon, markets open.
const MOMENT = new Date("2026-11-25T14:30:00Z");

const browser = await chromium.launch({ channel: "chrome" });

// Where an app's shots are taken: its `shot` link, or its first showcase link; and on the phone, its `shot` tab.
const phoneTab = (app, size) => (size.name === "phone" ? app.shot?.phoneTab : undefined);

async function openAt(page, app, size) {
  await page.goto(app.url ?? `${base}${demoPath(app)}`);
  // The first pane on screen: on a phone the layout's first pane may be folded.
  await page.locator("section[data-pane]:visible").first().waitFor({ timeout: 30_000 });
  const tab = phoneTab(app, size);
  if (tab) await page.locator('[role="tab"]', { hasText: tab }).first().click();
}

async function shoot(app, theme, size) {
  const context = await browser.newContext({
    viewport: size.viewport,
    deviceScaleFactor: size.scale,
    isMobile: size.mobile,
    hasTouch: size.mobile,
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(MOMENT);
  await openAt(page, app, size);
  await page.waitForLoadState("networkidle").catch(() => {});
  // Fonts, map tiles and charts settle after the panes are there.
  await page.waitForTimeout(2500);
  // The status line (the full-width bar that holds the maker's mark) says who made the app, not what it does:
  // collapsed, so the panes take its room.
  const hid = await page.evaluate(() => {
    let el = document.querySelector(".maker");
    while (el && el.getBoundingClientRect().width < innerWidth * 0.9) el = el.parentElement;
    if (!el || el === document.body || el.getBoundingClientRect().height > 64) return false;
    // Collapsed rather than removed, so it keeps its place in the app's grid (Studio's rows go by order).
    el.style.cssText += ";height:0;min-height:0;padding:0;border:0;overflow:hidden;box-shadow:none";
    // The shared shell gives it a fixed row (--status-h).
    for (const at of [document.documentElement, el.parentElement])
      at?.style.setProperty("--status-h", "0px");
    return true;
  });
  if (!hid) console.warn(`showcase-shots: ${app.id} has no status line to hide`);
  await page.waitForTimeout(800);
  const png = join(out, `${app.id}-${theme}${size.suffix}.png`);
  await page.screenshot({ path: png });
  execFileSync("cwebp", ["-quiet", "-q", "78", png, "-o", png.replace(/\.png$/, ".webp")]);
  rmSync(png);
  console.log(`showcase-shots: ${app.id} (${theme}, ${size.name})`);
  await context.close();
}

try {
  const only = process.env.APPS?.split(",");
  for (const app of only
    ? [...EXAMPLES, ...COMMUNITY].filter((a) => only.includes(a.id))
    : EXAMPLES)
    for (const theme of ["light", "dark"]) {
      if (theme === "dark" && app.opens === "dark") continue;
      await Promise.all(SIZES.map((size) => shoot(app, theme, size)));
    }
} finally {
  await browser.close();
  server.kill();
}
