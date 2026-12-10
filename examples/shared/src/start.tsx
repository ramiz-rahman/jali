/** Starts an app on the shared database and shell: Data Studio and Loan review differ in their workspace and data. */
import { createRoot } from "react-dom/client";
import type { Jali } from "jali-layout";
// The e2e handle below drives a pane's activity, which only the pane's own content reports (useActivity): test
// plumbing, not an app's need.
// oxlint-disable-next-line eslint/no-restricted-imports
import { storeOf } from "jali-layout/adapter";
import type { DataLayer } from "./data/types";
import { App, type AppChrome } from "./shell/App";
// Jali's faces, which these apps use as their own (tokens.css), then the shell's styles and Jali's.
import "@fontsource/atkinson-hyperlegible-next/latin-400.css";
import "@fontsource/atkinson-hyperlegible-next/latin-500.css";
import "@fontsource/atkinson-hyperlegible-next/latin-600.css";
import "@fontsource/atkinson-hyperlegible-mono/latin-400.css";
import "@fontsource/atkinson-hyperlegible-mono/latin-500.css";
import "./shell/styles/index.css";
import "jali-layout/styles.css";
import "jali-layout/docks.css";

function parseChromeParam(): { width?: number; height?: number } | undefined {
  const raw = new URLSearchParams(location.search).get("chrome");
  if (!raw) return undefined;
  const [w, h] = raw.split(",").map(Number);
  return {
    ...(Number.isFinite(w) ? { width: w } : {}),
    ...(Number.isFinite(h) ? { height: h } : {}),
  };
}

function applyDevHooks(jali: Jali) {
  if (!(import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) return;
  const store = storeOf(jali);
  (window as unknown as { __jali?: unknown }).__jali = {
    actions: store.actions,
    subscribe: store.subscribe,
  };
  const chrome = store.env.page ? parseChromeParam() : undefined;
  if (chrome && store.env.page) store.env.page.chrome = chrome;
}

/**
 * Mounts the app. `chrome` is what its bar says (its name; on a curated page, what one item is called). `data` is its
 * database (`createDataLayer(dataset)`), which an app may read from before it makes its workspace (Loan review's
 * bindings).
 */
export function start(jali: Jali, chrome: AppChrome, data: DataLayer) {
  // Right-to-left mode (`?dir=rtl`): the page reads right to left, as an Arabic or Hebrew app does. Jali follows the page.
  if (new URLSearchParams(location.search).get("dir") === "rtl")
    document.documentElement.dir = "rtl";

  void data.api.ready();
  applyDevHooks(jali);

  const root = document.getElementById("root");
  if (!root) throw new Error("The page has no #root to mount the app in");
  createRoot(root).render(<App jali={jali} data={data} chrome={chrome} />);
}
