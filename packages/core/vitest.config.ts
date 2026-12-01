import { defineConfig, defaultClientConditions, defaultServerConditions } from "vite-plus";

// @jali/core's unit tests (`vp test run` at the root runs them as the "core" project): tests/, and the layout tree's
// own beside its source (src/layout/test/). They import @jali/core and nothing of React; a test that renders is in
// packages/react/tests. An engine test writes its kinds as an app does (`definePane`, tests/fixtures/kinds.ts, on
// core's defineKind) with Jali's defaults' engine halves (tests/fixtures/features.ts); the ones that need a whole
// instance (a data browser's kinds and a curated page) share tests/fixtures/workspace.ts, plain kinds the package
// owns. The package resolves to its source, never a stale dist/.
export default defineConfig({
  root: import.meta.dirname,
  resolve: { conditions: ["source", ...defaultClientConditions] },
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  test: {
    name: "core",
    globals: true,
    // Vitest's 5 s default fails a test that is only slow because the machine is busy, and an async test that
    // times out leaves its work running into the tests after it. These tests check counts and orders, not time, so
    // the limit only ends a hang.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    environment: "jsdom",
    // `pnpm coverage`: what this package's own tests reach of its source (node_modules/.coverage/core/index.html).
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.*", "src/layout/test/**", "**/*.d.ts"],
      reporter: ["text-summary", "html"],
      // A floor just under today's: a change that leaves more of the source untested fails here.
      thresholds: { statements: 88, branches: 83, functions: 87, lines: 90 },
      reportsDirectory: "../../node_modules/.coverage/core",
    },
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
  },
} as any);
