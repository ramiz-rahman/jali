import {
  defineConfig,
  defaultClientConditions,
  defaultServerConditions,
  lazyPlugins,
} from "vite-plus";
import react from "@vitejs/plugin-react";

// @jali/react's tests (`vp test run` at the root runs them as the "react" project): tests/, and src/bundle.test.ts.
// Every test that renders is here; the engine's own are core's. None imports an example app (the apps' own suites
// test them).
// A test that needs a whole instance uses core's fixture (packages/core/tests/fixtures/workspace.ts). The packages
// resolve to their source, never a stale dist/.
export default defineConfig({
  root: import.meta.dirname,
  plugins: lazyPlugins(() => [react()]),
  resolve: { conditions: ["source", ...defaultClientConditions] },
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  test: {
    name: "react",
    globals: true,
    // Vitest's 5 s default fails a test that is only slow because the machine is busy, and an async test that
    // times out leaves its work running into the tests after it. These tests check counts and orders, not time, so
    // the limit only ends a hang.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    environment: "jsdom",
    // `pnpm coverage`: what this package's own tests reach of its source (node_modules/.coverage/react/index.html).
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.*", "src/layout/test/**", "**/*.d.ts"],
      reporter: ["text-summary", "html"],
      // A floor just under today's: a change that leaves more of the source untested fails here.
      thresholds: { statements: 89, branches: 84, functions: 87, lines: 90 },
      reportsDirectory: "../../node_modules/.coverage/react",
    },
    include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
  },
} as any);
