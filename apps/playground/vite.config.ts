import { defineConfig, defaultClientConditions } from "vite-plus";
import react from "@vitejs/plugin-react";
import { buildSync } from "esbuild";
import { resolve } from "node:path";

// A separate, self-contained script for the opaque-origin frame. It never imports
// anything from the parent page and requires no package registry at runtime.
export default defineConfig({
  root: __dirname,
  base: "./",
  resolve: { conditions: ["source", ...defaultClientConditions] },
  plugins: [
    react(),
    {
      name: "playground-preview",
      resolveId(id) {
        if (id === "virtual:preview") return "\0virtual:preview";
      },
      load(id) {
        if (id !== "\0virtual:preview") return;
        const entry = resolve(__dirname, "src/preview.ts");
        this.addWatchFile(entry);
        const bundle = buildSync({
          entryPoints: [entry],
          write: false,
          bundle: true,
          minify: true,
          format: "iife",
          platform: "browser",
          loader: { ".css": "text" },
          define: { "process.env.NODE_ENV": '"production"' },
        });
        return "export default " + JSON.stringify(bundle.outputFiles[0]!.text);
      },
    },
  ],
});
