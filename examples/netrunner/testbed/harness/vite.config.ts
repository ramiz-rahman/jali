import { defineConfig } from "vite-plus";

// Builds the test bed's page into ./dist, which compose.yaml mounts into the client container.
export default defineConfig({
  root: __dirname,
  base: "./",
  cacheDir: "../../../../node_modules/.vite-handshake-testbed",
  build: { outDir: "dist", emptyOutDir: true },
});
