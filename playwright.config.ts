import { defineConfig } from "@playwright/test";
import { browsers, TRACE, WORKERS } from "./e2e/fixtures/browsers";
import { devServer } from "./e2e/fixtures/server";

const SCREENS = !!process.env.SCREENS;
// Jali's browser tests run against two example apps: Data Studio (the free workspace, the base URL) and Loan review
// (the curated page, `REVIEW_URL` in e2e/fixtures/app.ts). Point at other dev servers with DATA_STUDIO_URL and
// LOAN_REVIEW_URL; the defaults are their usual ports. The suite starts both servers itself and refuses a port someone
// else holds; REUSE_SERVER=1 runs against servers you started (e2e/fixtures/server.ts).
const STUDIO = process.env.DATA_STUDIO_URL ?? "http://localhost:5300";
const REVIEW = process.env.LOAN_REVIEW_URL ?? "http://localhost:5350";
// Copy link writes the clipboard: Chrome asks for these by name, WebKit lets the click write it and takes none.
const CLIPBOARD = ["clipboard-read", "clipboard-write"];

// Normal runs (`pnpm test:e2e`) never write docs/screens. `pnpm screens` sets SCREENS=1 and runs the `screens`
// project, which re-runs the area specs with app.shot() enabled, plus screens.spec.ts (the shelf shots).
export default defineConfig({
  testDir: "./e2e",
  // The public site's check has its own config and server (e2e/site/playwright.config.ts).
  testIgnore: /\/site\//,
  timeout: 90_000,
  // Spec files run side by side (WORKERS at once); the tests in one file run in order.
  fullyParallel: false,
  workers: WORKERS,
  reporter: [["list"]],
  // Strict, so the tests never drift to another port while waiting.
  webServer: [devServer("examples/data-studio", STUDIO), devServer("examples/loan-review", REVIEW)],
  use: {
    baseURL: STUDIO,
    viewport: { width: 1600, height: 900 },
    // Tests read end positions; panes move (160ms, --jali-duration) only when motion is allowed.
    reducedMotion: "reduce",
    trace: TRACE,
  },
  // Every spec in Chrome and WebKit (e2e/fixtures/browsers.ts); the shots in Chrome only, so they stay one set.
  projects: SCREENS
    ? [{ name: "screens", use: { channel: "chrome", permissions: CLIPBOARD } }]
    : browsers({ chrome: { permissions: CLIPBOARD } }).map((p) => ({
        ...p,
        testIgnore: [/screens\.spec\.ts/, /\/site\//],
      })),
});
