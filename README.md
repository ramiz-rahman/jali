# Jali

**A new layout primitive for React.** Define a pane once. Open it for any record, put two records side by side or group them in tabs. When space runs out, Jali folds panes into tabs and restores them as the window widens.

[Try Trips](https://jali.ramizrahman.com/apps/trips/?preset=plan) · [Quickstart](https://jali.ramizrahman.com/get-started/quickstart) · [Playground](apps/playground) · [API reference](https://jali.ramizrahman.com/reference/overview) · [Migration guides](packages/jali/docs/migrate.md)

<a href="https://jali.ramizrahman.com/apps/trips/?preset=plan">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/docs/public/media/examples/trips-dark.webp">
    <img width="76%" src="apps/docs/public/media/examples/trips-light.webp" alt="Trips on desktop with a map, itinerary and place details beside the trip overview">
  </picture>
</a>
<a href="https://jali.ramizrahman.com/apps/trips/?preset=plan">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/docs/public/media/examples/trips-dark-phone.webp">
    <img width="22.3%" src="apps/docs/public/media/examples/trips-light-phone.webp" alt="The same trip on a phone with one pane visible at a time">
  </picture>
</a>

**Try it.** Pick a pin on the map in [Trips](https://jali.ramizrahman.com/apps/trips/?preset=plan). The itinerary and place details follow your selection. Narrow the window, switch panes, then widen it again.

Your app owns the data and React components. Jali handles placement, resizing, drag and drop, keyboard navigation and undo. Add `urlSync()` to share the layout in a link. The TypeScript core has no runtime dependencies.

## Quick start

```sh
npm install jali-layout
```

In a Vite React TypeScript starter, replace `src/main.tsx` and create `src/app.css`. The button opens a second note using the same pane definition.

```tsx
import { createRoot } from "react-dom/client";
import { createJali } from "jali-layout";
import { JaliRoot, definePane } from "jali-layout/react";
import { defaultFeatures } from "jali-layout/features";
import "./app.css";
import "jali-layout/styles.css";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component({ params, openBeside }) {
    const next = params.id + 1;
    return (
      <div className="note">
        <button onClick={() => openBeside(note({ id: next }))}>Open note {next}</button>
      </div>
    );
  },
});

const jali = createJali({
  panes: [note],
  layout: note({ id: 1 }),
  features: defaultFeatures(),
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} className="app" />);
```

```css
/* Name the layers once. Jali's styles sit in `jali`; anything in a later layer wins without !important. */
@layer base, jali;

@layer base {
  html,
  body,
  #root {
    height: 100%;
    margin: 0;
  }
  body {
    font-family: system-ui, sans-serif;
    background: var(--jali-canvas);
    color: var(--jali-text);
  }
}

/* Jali fills whatever box you give it. */
.app {
  height: 100%;
  display: grid;
}
.note {
  padding: 1rem;
}
```

Run `npm run dev` and choose **Open note 2**. Reload the page. Both notes return because `defaultFeatures()` includes URL sync. Press **⌘K** on macOS or **Ctrl+K** on Windows and Linux to see the available commands.

If the page is blank, check that the parent of `JaliRoot` has a height. The [Quickstart](https://jali.ramizrahman.com/get-started/quickstart) walks through the code.

## See what you can build

| Live app                                                                                           | Try this                                                             | Source                                |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------- |
| [Trips](https://jali.ramizrahman.com/apps/trips/?preset=plan)                                      | Select a map pin to find the stop in the itinerary.                  | [Trip planner](examples/trips)        |
| [Data Studio](https://jali.ramizrahman.com/apps/data-studio/?preset=launch-chain)                  | Select a launch to see its mission and rocket update together.       | [Data explorer](examples/data-studio) |
| [Loan review](https://jali.ramizrahman.com/apps/loan-review/?page=loan-review&item=4&tab=overview) | Switch to Split view to compare borrower and property details.       | [Review queue](examples/loan-review)  |
| [Markets](https://jali.ramizrahman.com/apps/markets/?preset=compare)                               | Keep one chart fixed while the other follows the watchlist.          | [Trading terminal](examples/markets)  |
| [Studio](https://jali.ramizrahman.com/apps/studio/?preset=edit)                                    | Press Space and follow the recording in the transcript and timeline. | [Audio editor](examples/studio)       |
| [Netrunner](https://jali.ramizrahman.com/apps/netrunner/?preset=lab)                               | Select a packet to inspect its layers and bytes together.            | [Network lab](examples/netrunner)     |

**Jali is built with Jali.** The [Playground](apps/playground) uses Jali Lite to arrange its code editor and live preview. To try it locally, run `pnpm install` at the repository root, then `pnpm --filter @jali/playground dev`.

## Find your next step

- [Why Jali](https://jali.ramizrahman.com/get-started/why-jali) covers alternatives, bundle sizes and when a simpler layout will do.
- [Installation](https://jali.ramizrahman.com/get-started/installation) covers Vite, Next.js and server rendering. [Key concepts](https://jali.ramizrahman.com/get-started/key-concepts) explains panes, references and layouts.
- [Migrate one screen](packages/jali/docs/migrate.md) from Dockview, FlexLayout, Golden Layout or React Resizable Panels.
- Coding agents can read the installed manual at `node_modules/jali-layout/docs/README.md`, the [online index](https://jali.ramizrahman.com/llms.txt) or the [Jali skill](skills/jali/SKILL.md).

## Contribute

Start with [setup and checks](CONTRIBUTING.md) and the [architecture](ARCHITECTURE.md). The [product brief](docs/BRIEF.md) and [design decisions](docs/DECISIONS.md) explain the choices behind [the published package](packages/jali).

Designed and built by [Ramiz Rahman](https://ramizrahman.com/). Licensed under [Apache 2.0](LICENSE).
