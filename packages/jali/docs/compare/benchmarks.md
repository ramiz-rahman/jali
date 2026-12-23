# React layout benchmarks

Compare the download size and resize cost of Jali, Dockview, FlexLayout, Golden Layout, React Mosaic and React Resizable Panels.

How much does a resizable split add to a React app? We put Draft and Review side by side in six published packages on 23 December 2026. Each editor is a text area. The window stays wide enough to show both throughout the test.

**For a fixed split, start with React Resizable Panels.** Its `Group` example added 17.8 KiB above plain React, the smallest download in this test. Jali 0.4.0 added 108.8 KiB, close to Dockview’s 109.9 KiB. FlexLayout used the most main-thread time during resizing, followed by Jali.

If people open more records as they work, [try keeping two orders open](https://jali.ramizrahman.com/#follow) and [narrow a layout](../recipes/responsive-panes.md). Those interactions fall outside this benchmark. For Lite and CompactRoot, see the [separate development build sizes](../get-started/why-jali.md#what-it-costs).

## Results

Choose **Download**, **Resize** or **Elements** to sort the chart. The table includes the lowest and highest resize samples for each library. The times cover all six width changes in a run.

| Package | JS (KiB) | CSS (KiB) | Total (KiB) | Resize (ms) | Range (ms) | Elements |
| --- | --- | --- | --- | --- | --- | --- |
| jali-layout 0.4.0 | 102.2 | 6.6 | 108.8 | 15.8 | 11.5–24.0 | 57 |
| dockview-react 8.11.1 | 99.4 | 10.5 | 109.9 | 13.6 | 11.2–15.3 | 60 |
| flexlayout-react 0.11.2 | 49.3 | 3.8 | 53.1 | 18.6 | 15.2–23.1 | 67 |
| golden-layout 2.6.0 | 29.5 | 2.2 | 31.6 | 10.0 | 8.2–12.2 | 36 |
| react-mosaic-component 7.3.0 | 40.0 | 3.0 | 42.9 | 8.1 | 6.1–9.4 | 53 |
| react-resizable-panels 4.28.0 | 17.8 | 0.0 | 17.8 | 9.5 | 8.5–10.8 | 8 |

[Download the raw JSON](https://jali.ramizrahman.com/layout-benchmark.json) or [inspect the benchmark runner](https://github.com/ramiz-rahman/jali/tree/master/tooling/compare).

React Mosaic and React Resizable Panels had the two lowest median resize times. Their sample ranges overlap. To choose between them, consider whether your app needs a [tree of tiles](react-mosaic.md) or a [split defined in JSX](react-resizable-panels.md).

### Since Jali 0.3.1

We ran the same benchmark with Jali 0.3.1 the same day, on a slightly slower GitHub runner. Resizing took 27.7 ms, 1.9 times as long as Dockview in that run. With 0.4.0 it takes 15.8 ms, 1.2 times as long as Dockview. The download grew from 101.5 KiB to 108.8 KiB.

## What we measured

- **Download.** We used esbuild 0.25.12 to minify each production build and compressed JavaScript and CSS separately with gzip level 9. We subtracted the compressed JavaScript of the [plain React app](#plain-react-baseline) from each JavaScript bundle. CSS includes imported themes and inlined images. We excluded shared page styles and rounded only after adding the bytes. One KiB is 1,024 bytes. Vite makes a smaller Jali bundle than esbuild does, so [the sizes we publish for each entry point](../get-started/why-jali.md#what-it-costs) are lower.
- **Resize.** We started at 1,440 × 900 pixels, then changed the width to 1,000, 1,280 and 1,440 pixels twice. We waited two animation frames after each change. Each sample is Chrome’s total main-thread task time across those six changes, measured with the DevTools `TaskDuration` counter. It includes browser automation overhead. It does not measure frame rate or time spent waiting for frames.
- **Elements.** We counted the HTML and SVG elements inside `#root` before resizing. This gives a sense of how much UI each example creates. It does not tell you how much memory it uses.

We used a GitHub-hosted `ubuntu-latest` runner with an AMD EPYC 9V45, headless Chrome 159.0.8154.58 with reduced motion, Node.js 26.15.0 and React 19.3.1. During warm-up we checked that both editors appeared side by side and shrank when we narrowed the window. We discarded that round, rotated the starting library and took the median of seven fresh pages per library. A second run put the six libraries in the same order for resizing.

## What this leaves out

The examples share the same editing task. Their controls differ. React Resizable Panels uses `Group` with a single separator. React Mosaic includes `MosaicWindow`. Jali uses `JaliRoot` with the base stylesheet and no optional features. The download includes everything those examples import.

A low resize time here tells you little about dragging a divider in a busy app. Before choosing, repeat a common task with your own data, editor components and typical number of panes. Check initial load, keyboard focus and how the layout handles a smaller screen.

## Run it yourself

Use a checkout containing this page, Node.js 26, npm and Google Chrome. From the repository root, run these commands.

```sh
cd tooling/compare
npm ci --ignore-scripts
node measure.mjs
```

Open `results.json` in that folder. It contains the package versions, browser, CPU, compressed byte counts and every sample. Run `node measure.mjs --summary` to print a Markdown table for all six libraries. Compare runs on the same machine with other applications idle. The timings will vary.

To run on GitHub, open [Compare](https://github.com/ramiz-rahman/jali/blob/master/.github/workflows/compare.yml) under **Actions** and choose **Run workflow**. The workflow uses Chrome on `ubuntu-latest`. It adds a table to the job summary and keeps `results.json` in the `compare-results` artifact for 14 days. The results above come from this workflow. Timings from another kind of machine aren’t comparable with them.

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

| If the main interaction is… | Start with |
| --- | --- |
| Moving a divider between fixed panels | [React Resizable Panels](react-resizable-panels.md) |
| Arranging tools around an editor | [Dockview](dockview.md) |
| Restoring tabsets and border panels | [FlexLayout](flexlayout.md) |
| Mounting existing DOM widgets in a docking layout | [Golden Layout](golden-layout.md) |
| Managing a tree of tiles in React state | [React Mosaic](react-mosaic.md) |
| Opening related records and keeping them reachable as space changes | [Jali](../get-started/why-jali.md) |

Already have a layout library? [Plan a migration one screen at a time](../migrate.md).
