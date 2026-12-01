import {
  defineConfig,
  defaultClientConditions,
  defaultServerConditions,
  lazyPlugins,
} from "vite-plus";
import react from "@vitejs/plugin-react";
export default defineConfig({
  // The root serves no app: each example has its own config (`vp dev examples/<name>`). This one holds the
  // formatter, the linter and the unit tests' projects, which resolve the packages to their source.
  plugins: lazyPlugins(() => [react()]),
  resolve: { conditions: ["source", ...defaultClientConditions] },
  // Tests in the node environment (server rendering) resolve them the same way.
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  // MDX is left as written: the formatter reflows JSX children and breaks fenced code inside components. So is the
  // Markdown tooling/agent-docs.mjs writes from it, which its --check compares byte for byte.
  fmt: {
    ignorePatterns: [
      "**/*.mdx",
      "packages/jali/docs/**",
      // Data kept exactly as fetched or generated: licence metadata, session transcripts, audio check reports.
      "examples/studio/licenses/**",
      "examples/studio/src/sessions/data/**",
      "examples/studio/scripts/audio/checks/**",
      // CyberSpec's source, kept as its shadcn registry writes it, so an update from the registry diffs cleanly.
      "examples/netrunner/src/vendor/**",
      // devices.css, kept as its author wrote it (less the frames the docs don't use).
      "apps/docs/src/vendor/**",
      // A search engine's site-verification file: its content is checked exactly as the engine issued it.
      "apps/docs/public/google*.html",
    ],
  },
  // oxlint's correctness and suspicious rules, React's (with the hooks'), accessibility's and imports', with type
  // information: promises that are dropped or misused, and assertions that assert nothing. The style and pedantic
  // categories are left out. A rule below is off where it mostly fires on code that is so on purpose.
  lint: {
    plugins: ["eslint", "typescript", "unicorn", "oxc", "react", "jsx-a11y", "import"],
    // Jali's own rules (tooling/lint/jali.mjs).
    jsPlugins: ["./tooling/lint/jali.mjs"],
    categories: { correctness: "error", suspicious: "error" },
    options: { typeAware: true },
    // CyberSpec's source is kept as its registry writes it (see fmt above).
    ignorePatterns: ["examples/netrunner/src/vendor/**"],
    rules: {
      "react/rules-of-hooks": "error",
      "react/exhaustive-deps": ["error", { additionalHooks: "useIsomorphicLayoutEffect" }],
      "import/no-duplicates": "error",
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
      "typescript/await-thenable": "error",
      "typescript/no-unnecessary-type-assertion": "error",
      // fallow checks import cycles (pnpm fallow).
      "import/no-cycle": "off",
      // The automatic JSX runtime: no `React` in scope.
      "react/react-in-jsx-scope": "off",
      // The React Compiler's rules. Jali isn't built with it, and its layout code reads refs during render, sets
      // state from effects and makes components from what the store holds, on purpose.
      "react/refs": "off",
      "react/immutability": "off",
      "react/set-state-in-effect": "off",
      "react/purity": "off",
      "react/globals": "off",
      "react/static-components": "off",
      "react/use-memo": "off",
      "react/memo-dependencies": "off",
      "react/preserve-manual-memoization": "off",
      "react/exhaustive-effect-dependencies": "off",
      // Casts sit where types meet data (JSON, the DOM, test doubles); tsc checks the rest.
      "typescript/no-unsafe-type-assertion": "off",
      // Jali's objects (the instance, the store) hold closures, not methods that read `this`.
      "typescript/unbound-method": "off",
      // An effect returns its cleanup on one path and nothing on the others.
      "typescript/consistent-return": "off",
      // Helpers sit beside the code that uses them, even when they could be hoisted.
      "unicorn/consistent-function-scoping": "off",
      // Sorting and reversing arrays the code just made.
      "unicorn/no-array-sort": "off",
      "unicorn/no-array-reverse": "off",
      // A name that says the same thing in an inner scope.
      "eslint/no-shadow": "off",
      // Leading underscores mark names left unused on purpose.
      "eslint/no-underscore-dangle": "off",
      // Stylesheets and other imports for their side effects.
      "import/no-unassigned-import": "off",
      // A loop whose condition is changed by a callback (a socket's close, a stream's end), or only guards.
      "eslint/no-unmodified-loop-condition": "off",
      // Values made text on purpose: an unknown error's message, a param in a warning, a test's label.
      "typescript/no-base-to-string": "off",
      "typescript/restrict-template-expressions": "off",
      // Text split into code points, as the code means.
      "typescript/no-misused-spread": "off",
      // Conversions that guard values looser at run time than their type (a database's counts, an optional browser
      // API), and type arguments and parameters spelt out where they document the type or let a caller name it.
      "typescript/no-unnecessary-type-conversion": "off",
      "typescript/no-unnecessary-type-arguments": "off",
      "typescript/no-unnecessary-type-parameters": "off",
      // Sorting text in its default order.
      "typescript/require-array-sort-compare": "off",
      // One handler per socket or request the code owns.
      "unicorn/prefer-add-event-listener": "off",
      // tsc checks default imports, Vite's `?raw` ones and the documented `import AxeBuilder` among them.
      "import/default": "off",
      "import/no-named-as-default": "off",
      // ARIA roles on Jali's own elements (a pane is a `group`, a tab strip a `tablist`), chosen over the tags.
      "jsx-a11y/prefer-tag-over-role": "off",
      // Lists, tab strips and canvases are composite widgets: the container takes the keys and moves a roving
      // focus, and a row or tab takes the click. These rules ask each part for its own keys and focus.
      "jsx-a11y/click-events-have-key-events": "off",
      "jsx-a11y/no-static-element-interactions": "off",
      "jsx-a11y/no-noninteractive-element-interactions": "off",
      "jsx-a11y/no-noninteractive-element-to-interactive-role": "off",
      "jsx-a11y/interactive-supports-focus": "off",
      // A region that scrolls takes focus so its keys scroll it (axe asks for it).
      "jsx-a11y/no-noninteractive-tabindex": "off",
      // A launcher, or a field that has just opened, takes focus as the person asked for it.
      "jsx-a11y/no-autofocus": "off",
      // aria-description (ARIA 1.3) is missing from the rule's table.
      "jsx-a11y/role-supports-aria-props": "off",
      // A pane's `section` and the peek's `aside` say their roles, so they are landmarks with their names.
      "jsx-a11y/no-redundant-roles": "off",
      // Separators, empty header cells and links whose text is code.
      "jsx-a11y/control-has-associated-label": "off",
      // A component's own `role` prop is no ARIA role.
      "jsx-a11y/aria-role": ["error", { ignoreNonDOM: true }],
    },
    overrides: [
      // Docs samples show a value on its own line ("keymap.label(id); // \"⌘K ⌘↵\""), on purpose.
      { files: ["apps/docs/src/samples/**"], rules: { "no-unused-expressions": "off" } },
      // Playwright's fixtures call their `use`, which is no React hook.
      { files: ["**/e2e/**"], rules: { "react/rules-of-hooks": "off" } },
      // A component reads the store through a subscription; the hooks that make them (state/) read it directly.
      {
        files: ["packages/react/src/**/*.{ts,tsx}"],
        rules: { "jali/no-render-store-read": "error" },
      },
      { files: ["packages/react/src/state/**"], rules: { "jali/no-render-store-read": "off" } },
      // An example is an app: it uses the public API, never the adapter's (a gap there is the public API's to fill).
      {
        files: ["examples/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              paths: [
                {
                  name: "jali-layout/adapter",
                  message: "An example uses the public API; add what it needs there instead.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
  // `vp test run` runs every project: each package's own (packages/*/vitest.config.ts) and the examples' unit tests.
  test: {
    projects: [
      "packages/core/vitest.config.ts",
      "packages/react/vitest.config.ts",
      {
        extends: true,
        test: {
          name: "examples",
          globals: true,
          // Vitest's 5 s default fails a test that is only slow because the machine is busy, and an async test that
          // times out leaves its work running into the tests after it. These tests check counts and orders, not time, so
          // the limit only ends a hang.
          testTimeout: 60_000,
          hookTimeout: 60_000,
          include: ["examples/*/src/**/*.test.{ts,tsx}"],
          environment: "jsdom",
        },
      },
    ],
  },
} as any);
