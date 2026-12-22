/**
 * A strict `style-src 'self'`, as many companies set. It drops the style attributes in a server's HTML and every
 * `<style>` in a popped-out window, and allows what a script sets, so both have to work through scripts.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { build, defaultClientConditions } from "vite-plus";
import { expect, test, type Page } from "@playwright/test";

/** What tooling/strict-csp/app.css asks for beside itself. */
const FONT =
  "examples/minimal/node_modules/@fontsource/atkinson-hyperlegible-mono/files/atkinson-hyperlegible-mono-latin-400-normal.woff2";
const POLICY = "default-src 'self'; style-src 'self'";
/** What the page is served: its address, and the file there. */
const files = new Map<string, { contentType: string; body: string | Buffer }>();

/** The policy the next page is sent with. */
let sent = "";
// A server of its own: Playwright's routes don't answer what a floating window asks for.
const server = createServer((req, res) => {
  const file = files.get(req.url!);
  res.writeHead(file ? 200 : 404, {
    "content-type": file?.contentType ?? "text/plain",
    "content-security-policy": sent,
  });
  res.end(file?.body);
});
test.afterAll(() => void server.close());

type Output = { type: string; fileName: string; code?: string; source?: string }[];
async function bundle(options: object): Promise<Output> {
  const built = await build({
    configFile: false,
    logLevel: "error",
    mode: "production",
    define: { "process.env.NODE_ENV": '"production"' },
    resolve: { conditions: ["source", ...defaultClientConditions] },
    ssr: { noExternal: true, resolve: { conditions: ["source", "module", "node", "import"] } },
    build: { write: false, assetsInlineLimit: 0, ...options },
  });
  return ((Array.isArray(built) ? built[0] : built) as { output: Output }).output;
}

test.beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "localhost", done));
  const [client, rendered] = await Promise.all([
    bundle({
      lib: { entry: "tooling/strict-csp/client.tsx", formats: ["iife"], name: "app" },
    }),
    bundle({ ssr: "tooling/strict-csp/server.tsx" }),
  ]);
  const css = client.find((f) => f.fileName.endsWith(".css"))!;
  files.set("/css/app.css", { contentType: "text/css", body: String(css.source) });
  files.set("/app.js", { contentType: "text/javascript", body: client.find((f) => f.code)!.code! });
  files.set("/css/fonts/relative.woff2", { contentType: "font/woff2", body: readFileSync(FONT) });
  // Rendered in Node, where there is no document: a browser that renders to a string takes some of a browser's paths.
  const file = test.info().outputPath("server.mjs");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, rendered.find((f) => f.code)!.code!);
  const { html } = (await import(pathToFileURL(file).href)) as { html: string };
  files.set("/", {
    contentType: "text/html",
    body: `<!doctype html><link rel="stylesheet" href="/css/app.css"><div id="root">${html}</div><script src="/app.js"></script>`,
  });
});

/** The workspace's page as a server would send it, hydrated. */
async function open(page: Page, policy: string) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("not hydrated")) errors.push(m.text());
  });
  sent = policy;
  await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
  await expect(page.locator("[data-dock]")).toBeVisible();
  expect(errors).toEqual([]);
}

const boxes = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("[data-pane], .jali-divider, .jali-tab-short")].map(
      (e) => {
        const r = e.getBoundingClientRect();
        const name = e.dataset.pane ?? e.dataset.divider ?? e.dataset.dockDivider ?? e.className;
        return `${name}: ${[r.x, r.y, r.width, r.height].map(Math.round).join(" ")}, ${getComputedStyle(e).visibility}`;
      },
    ),
  );

test.describe.configure({ timeout: 20_000 });

test("a server-rendered workspace is laid out and pressed as without the policy", async ({
  page,
}) => {
  await open(page, "default-src * 'unsafe-inline'");
  const usual = await boxes(page);
  await open(page, POLICY);
  await expect.poll(() => boxes(page)).toEqual(usual);
  for (const n of [1, 2, 3, 4, 6]) {
    const button = page.getByRole("button", { name: `Press note ${n}` });
    await button.click({ timeout: 2000 });
    await expect(button).toHaveAttribute("data-pressed", "");
  }
});
