import { resolve } from "node:path";
import { defineConfig, defaultClientConditions } from "vite-plus";
import react from "@vitejs/plugin-react";

// Resolves jali-layout to the packages' source ("source" condition), so the app runs them without a build.
export default defineConfig({
  root: __dirname,
  // "./": every asset is linked relative to the page, so the built site works from any path. The layout lives in
  // the query string, which any path keeps.
  base: "./",
  build: {
    rolldownOptions: {
      input: {
        compact: resolve(__dirname, "compact.html"),
        agents: resolve(__dirname, "agents.html"),
        vanilla: resolve(__dirname, "vanilla.html"),
        studio: resolve(__dirname, "index.html"),
        lite: resolve(__dirname, "lite.html"),
      },
    },
  },
  // Its own dependency cache, so it can run beside the other examples' dev servers.
  cacheDir: "../../node_modules/.vite-example-data-studio",
  plugins: [react()],
  resolve: { conditions: ["source", ...defaultClientConditions] },
  // PGlite loads its WebAssembly and data files itself; pre-bundling breaks their URLs.
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
  // The database's worker (src/data/db.worker.ts) loads PGlite and GCAT's rows as chunks of their own.
  worker: { format: "es" },
  // Not strict: when another checkout already holds 5300, `vp dev` takes the next free port and prints it.
  server: { port: 5300 },
  preview: { port: 5300 },
});
