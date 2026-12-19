# React layout benchmarks

Compare the download size and resize cost of Jali, Dockview, FlexLayout, Golden Layout, React Mosaic and React Resizable Panels.

How much does it cost to put two editable notes side by side? We built the same small React app six ways and measured each published package on 19 December 2026.

**React Resizable Panels had the smallest download** at 17.7 KiB above the React baseline. Jali 0.3.1 added 101.5 KiB and had the highest median resize time in this test. For a fixed pair of editors, start with a simple splitter.

## Results

Choose a metric to compare all six builds. Smaller values mean fewer bytes, less main-thread work or fewer elements. The table shows all three, including the range of resize times.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.3.1 | 94.8 | 6.6 | 101.5 | 18.7 | 13.6–21.3 | 64 |
| dockview-react 8.11.1 | 99.4 | 10.5 | 109.9 | 12.0 | 8.3–12.8 | 60 |
| flexlayout-react 0.11.2 | 49.3 | 3.8 | 53.1 | 13.7 | 10.5–18.6 | 67 |
| golden-layout 2.6.0 | 29.5 | 2.2 | 31.6 | 9.1 | 5.6–9.9 | 36 |
| react-mosaic-component 7.3.0 | 40.0 | 3.0 | 42.9 | 5.2 | 4.3–8.7 | 53 |
| react-resizable-panels 4.27.5 | 17.7 | 0.0 | 17.7 | 5.9 | 4.9–8.1 | 8 |

[Download the raw JSON](https://jali.ramizrahman.com/layout-benchmark.json) or [inspect the benchmark runner](https://github.com/ramiz-rahman/jali/tree/master/tooling/compare).

React Mosaic and React Resizable Panels had the lowest median task times. Their ranges overlap. A small difference in one run is a poor reason to choose between them.

## What we measured

- **Download.** We built each example with esbuild 0.25.12 in production mode and minified the output. We compressed the JavaScript and CSS separately with gzip level 9. We subtracted the compressed JS of the plain React app below. CSS includes imported themes and inlined images. The shared page styles are excluded. Totals use unrounded bytes. One KiB is 1,024 bytes.
- **Resize.** We started at 1,440 × 900 pixels, then changed the width to 1,000, 1,280 and 1,440 pixels twice. We waited two animation frames after each change. Each sample is Chrome’s total main-thread task time across those six changes, measured with the DevTools `TaskDuration` counter. It includes browser automation overhead. It does not measure frame rate or time spent waiting for frames.
- **Elements.** We counted the HTML and SVG elements inside `#root` before resizing. This gives a sense of how much UI each example creates. It does not tell you how much memory it uses.

We used an Apple M4 on macOS, headless Chrome 159.0.8154.110, Node.js 26.15.1 and React 19.3.1. We discarded one warm-up round, rotated the starting library and took the median of seven fresh pages per library. We checked that both editors were visible side by side and shrank at the narrower width.

## What this leaves out

Each app renders two text areas. Some libraries also render tabs, menus and docking controls. React Resizable Panels uses its basic `Group` here. Its `Workspace` would be a different test. Jali uses `JaliRoot` with the base stylesheet and no optional features.

The window stays wide enough for both editors. This test says nothing about folding on a phone, dragging a divider, initial load time, dozens of panes or the cost of rendering your own data. It covers the published packages in the table. Development builds can differ.

## Run it yourself

Use a checkout containing this page, Node.js 26, npm and Google Chrome. From the repository root, run these commands.

```sh
cd tooling/compare
npm ci --ignore-scripts
node measure.mjs
```

Open `results.json` in that folder. It contains the package versions, browser, CPU, compressed byte counts and every sample. Run `node measure.mjs --summary` to print a Markdown table for all six libraries. Compare runs on the same machine with other applications idle. The timings will vary.

You can also run the benchmark on demand in GitHub Actions with the [Compare workflow](https://github.com/ramiz-rahman/jali/blob/master/.github/workflows/compare.yml) (**Actions → Compare → Run workflow**). It measures all six libraries on `ubuntu-latest` with Chrome, writes a summary table to the job summary and uploads `results.json` as the `compare-results` artifact for 14 days. Compare CI runner timings only with other runs on the same runner, not with the local macOS timings above.

### Shared page styles

Each app starts with an empty `<div id="root"></div>` and these styles. In a Vite app, replace the starter CSS with this file and load it from `index.html` using `<link rel="stylesheet" href="/src/app.css" />`.

`app.css`

```css
body {
  margin: 0;
}
#root {
  position: relative;
  height: 100vh;
  display: grid;
}
textarea {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
```

### Plain React baseline

`base.jsx`

```jsx
import { createRoot } from "react-dom/client";

createRoot(document.getElementById("root")).render(
  <>
    <textarea aria-label="Draft" />
    <textarea aria-label="Review" />
  </>,
);
```

## Choose a library

- [Dockview](dockview.md) for docking tools around an editor.
- [React Resizable Panels](react-resizable-panels.md) for a resizable split.
- [FlexLayout](flexlayout.md) for a model of tabsets and borders.
- [Golden Layout](golden-layout.md) for a layout that hosts components outside React.
- [React Mosaic](react-mosaic.md) for a tiling tree you can control from React.

For Jali’s approach, [try the same split](../recipes/resizable-panels.md) and [see how panes fold](../recipes/responsive-panes.md).
