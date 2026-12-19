# Measure a two-editor React layout

Run from this folder with Node.js 26, npm and Google Chrome installed.

```sh
npm ci --ignore-scripts
node measure.mjs
```

This folder has its own lockfile so the benchmark uses npm releases, including Jali. The runner reads the same [JSX files](../../apps/docs/src/samples/compare) that the site displays. Playwright serves a local page from memory. Each library gets a new browser context for each round.

The runner writes `results.json` here. It leaves the [published run](../../apps/docs/src/compare/results.json) alone. For a new report, review the raw measurements, update that snapshot and the date, versions and conclusions in [the comparison pages](../../apps/docs/src/docs/compare), then run `node tooling/agent-docs.mjs` from the repository root.

- `baselineJS` is the gzip byte count of the React app with two text areas.
- `jsBytes` is the gzip byte count above that baseline. `cssBytes` includes the imported styles and any inlined images.
- `resizeMs` lists Chrome main-thread task time in milliseconds for each sequence of viewport changes. `widths` gives the sequence in CSS pixels. The height stays at 900 pixels.
- `elements` counts elements inside the root before each sequence. The first warm-up round is excluded from both arrays.

Use the same browser, machine and power settings for comparisons. See the [method and limitations](../../apps/docs/src/docs/compare/benchmarks.mdx).
