# Contributing to Jali

How to set up the repo, what must pass before a change lands, and how work is done here. How Jali is built is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Set up

You need Node 22.23 or later (vite-plus requires it; Node 24 and 26 work) and pnpm.

```sh
pnpm install
pnpm data-studio      # an example app, on :5300
```

The repo is a pnpm workspace:

| Folder           | What it is                                                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/jali`  | `jali-layout`, the one published package. Its entries re-export the two below; `vp pack` bundles them.                                                  |
| `packages/core`  | `@jali/core` (private): the framework-free core.                                                                                                        |
| `packages/react` | `@jali/react` (private): the React adapter, its parts and styles.                                                                                       |
| `apps/docs`      | The docs site (Astro): `pnpm --filter @jali/docs dev`, on :5400. See [apps/docs/AGENTS.md](apps/docs/AGENTS.md).                                        |
| `examples/`      | Six example apps, plus `minimal` (the Quickstart's app) and `own-icons` (a size check). Held to [docs/EXAMPLES-STANDARD.md](docs/EXAMPLES-STANDARD.md). |
| `e2e/`           | Jali's browser tests, against Data Studio and Loan review.                                                                                              |
| `tooling/`       | The checks and generators: `verify`, `size`, `docs-check`, `agent-docs`, `pack-check`, `public-types`, `consumers`, `icons`, the React 18 check.        |
| `skills/jali`    | The skill a coding agent loads to build with Jali.                                                                                                      |
| `docs/`          | The product brief, the decisions and the migration notes. Past reviews are archived out of the tree: `git show 402d6410:docs/reviews/<file>`.           |

| App             | Start it           | Port |
| --------------- | ------------------ | ---- |
| Data Studio     | `pnpm data-studio` | 5300 |
| Loan review     | `pnpm loan-review` | 5350 |
| Markets         | `pnpm markets`     | 5320 |
| Studio          | `pnpm studio`      | 5330 |
| Trips           | `pnpm trips`       | 5340 |
| The minimal app | `pnpm minimal`     | 5310 |

## While you work: `pnpm check`

`pnpm check` is the loop to run after each change, in well under a minute: the typecheck, lint, and the unit tests that
import what you changed (uncommitted files; `vp test run --changed origin/master` covers a whole branch). The rest is
CI's: every pull request runs `verify --quick` on Linux, macOS and Windows, and the browser suites and React 18 on top
(`.github/workflows/ci.yml`), so a full local run is only for a change CI can't judge until it is pushed, such as one
to the gates themselves, or before cutting a release.

| Run                   | Takes     | When                                                                  |
| --------------------- | --------- | --------------------------------------------------------------------- |
| `pnpm check`          | 10–40 s   | After each change                                                     |
| `pnpm verify --quick` | a few min | Optional, before opening a pull request: every gate without a browser |
| `pnpm verify <gate>…` | varies    | One gate you touched: `pnpm verify size`, `pnpm verify e2e-docs`      |
| `pnpm verify`         | ~30 min   | Rarely: CI runs all of it on every pull request                       |

## Every gate: `pnpm verify`

`pnpm verify` runs every gate, carries on past a failure, and ends with one line per gate. Any failure exits 1, and each gate's full output is in `node_modules/.verify/<gate>.log`. Every gate must pass before a change merges. The gates without a browser run four at a time (`--jobs=N` to change it), except where one rebuilds what another reads: `size` waits for `unit`, and `pack` for `size`. The browser suites follow, one suite at a time, each running four tests at once (`WORKERS` in `e2e/fixtures/browsers.ts`; `--workers=1` runs a suite one test at a time).

| Gate             | What it checks                                                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `typecheck`      | The packages, the examples, the docs site and its samples, and the type tests                                                                                                                                               |
| `lint`, `fmt`    | `vp lint`, and `vp fmt --check` (MDX and the generated Markdown are left as written)                                                                                                                                        |
| `case`           | Every tracked path is spelt in git as on disk, and every relative import in its file's own case: names that only work where case is ignored (`tooling/case-check.mjs`)                                                      |
| `unit`           | Every package's and example's unit tests                                                                                                                                                                                    |
| `docs-reference` | The reference covers every export, command, key and token; the Markdown export; the tests the guides show (the testing guide's, the router adapter's, the Quickstart's walkthrough)                                         |
| `docs-check`     | Every code block on the site typechecks, and every reference table matches the type it documents (`tooling/docs-check.mjs`)                                                                                                 |
| `agent-docs`     | `packages/jali/docs` is up to date with the site (run `pnpm agent-docs` to write it)                                                                                                                                        |
| `consumers`      | Every public name has a consumer: each value an app entry of `jali-layout` exports, each `createJali` and pane-kind option, and each exported type is used by an example (`tooling/consumers.mjs`)                          |
| `fallow`         | The architecture (the packages' zones, the banned imports, import cycles), dead code, duplication and complexity, with [fallow](https://fallow.tools): nothing new beyond `tooling/fallow`'s baselines (see "Code quality") |
| `react18`        | The committed HEAD's tests with React 18                                                                                                                                                                                    |
| `size`           | What each scenario ships of Jali, against its budget, and that no feature's code leaks into a scenario without it                                                                                                           |
| `pack`           | `jali-layout` packed, every type its signatures name exported (`tooling/public-types.mjs`), `examples/minimal` built from the tarball, and a server render hydrated from it                                                 |
| `docs-build`     | The docs site prerenders every page                                                                                                                                                                                         |
| `e2e-*`          | The browser suites: Jali's (`e2e/`), each example's, and the docs site's. `e2e-site` builds the public site and opens every hosted app from its folder (`e2e/site`)                                                         |

- `pnpm verify --quick` skips the browser suites and the React 18 check. Enough while you work; run the full one before a change to `packages/`, or to anything a browser suite covers, is committed.
- `pnpm verify lint fmt` runs only the gates named.
- The browser suites start their own servers on free ports, so `pnpm verify` runs beside your dev servers. A suite run on its own uses the port its URL variable names (`DATA_STUDIO_URL`, `DOCS_URL`, …), stops if something else holds it, and reuses your server only with `REUSE_SERVER=1`.

The public site, jali.ramizrahman.com, is the docs with every example app under `/apps/<name>/`, built into `site/` by `pnpm build:site` from one commit. `pnpm preview:site` serves it as Netlify does (port 5480). Netlify builds it from `netlify.toml` on every push, and every pull request gets a Deploy Preview.

CI (`.github/workflows/ci.yml`) runs the gates that need no browser on Linux, macOS and Windows, the React 18 check, Jali's e2e suite in Chrome, WebKit and Firefox (`JALI_FIREFOX=1`, which `pnpm verify` leaves off to stay quick), the docs site's e2e suite in Chrome and WebKit, and checks the workflows themselves (actionlint and zizmor), on every push and pull request. Its last job, **CI passed**, passes when every other blocking job did; it is the check master's ruleset requires. The one exception is a macOS leg that no runner ever took (GitHub's macOS capacity): it passes with a warning, and `gh run rerun <run> --failed` runs the Mac leg again.

On their own: `pnpm test`, `pnpm e2e`, `pnpm exec playwright test -c examples/<name>` or `-c apps/docs`, `pnpm typecheck`, `pnpm size`, `pnpm docs-check`, `pnpm test:react18`, `pnpm pack-check`.

## Exploratory testing: `pnpm bombadil`

[Bombadil](https://github.com/antithesishq/bombadil), Antithesis's property-based fuzzer for web UIs, drives each example app at random for a while: clicks, typing, Back, Forward and Reload, dragging dividers and panes, resizing the window, and Jali's keys and chords. In every state it checks the properties in `tooling/bombadil/jali.spec.ts`: no console errors (Jali's development checks are console errors), no two panes overlapping, one selected tab per strip, dividers within their range, focus never dropped on `<body>` by a key, the same address in the same window showing the same panes, and a reload keeping the address. In an app with docks (`docks()`: Data Studio's and Loan review's), it also opens, moves and closes them through ⌘K and checks that an edge dock never covers a layout pane, side docks own the corners, one dock shows per place, a shared edge's tabs list its docks, a floating dock stays in the workspace, a dock's splitter states its size, every open dock can be reached, a phone shows docks as sheets, a maximised dock covers the layout, no dock is ever in the address, and a reload brings back the open docks. Jali Lite has checks of its own, in `tooling/bombadil/lite.spec.ts`. The compact and vanilla renderers share `tooling/bombadil/panels.spec.ts`, and floating panes (`floats()`) are checked in the main spec. Bombadil finds what the tests don't think to try, so it is not a gate: run it when a change touches how panes move, fold or take focus, and before a release.

```sh
pnpm bombadil                                  # the six example apps, 10 minutes each
pnpm bombadil trips netrunner --minutes 3      # some apps (minimal and own-icons run by name too)
pnpm bombadil minimal --minutes 1 --headed     # watch it
pnpm bombadil lite                             # Jali Lite, on Data Studio's lite.html
pnpm bombadil agents compact vanilla           # Data Studio's review desk (floats), CompactRoot, and Jali without React
```

It runs on a Mac with Apple silicon or on Linux, with Google Chrome or Chromium (set `CHROME` to a browser it doesn't find); on Windows, in WSL. The first run fetches Bombadil (about 20 MB) into `node_modules/.cache/bombadil` and checks it against npm's integrity; nothing is added to the install. Each app gets its own dev server on a free port, so a run goes on beside yours, and Chrome resolves only localhost, so the apps' outside services (Netrunner's speed tests and lookups, Markets' feed) get no traffic. It exits 1 when a property was violated (`--report-only` reports and exits 0) and when a run couldn't complete. Don't run the Playwright suites in the same checkout during a run: Playwright empties `test-results/` as it starts, Bombadil's log with it, and the run stops.

CI runs it on demand: Actions → **Bombadil** → Run workflow, or `gh workflow run bombadil.yml -f apps="trips netrunner" -f minutes=5`. Each app is a job; its summary has the table of violations, and its artifact `bombadil-<app>` has the log and the trace. A pull request that changes the spec, the runner or the workflow gets a one-minute run of `minimal`.

**Reading a run.** `test-results/bombadil/<app>/log.txt` has each violation, with the state's values and the actions around it. `pnpm bombadil trace test-results/bombadil/<app>/trace.bin --state 120..125 --screenshots shots` prints those states and saves their screenshots, and each state's address reopens it. A violation is a lead, not a finding: reproduce it on its own (a Playwright script with real key presses) before filing it. Some are known not to be bugs:

- `chordsKeepFocus`: chords are synthetic keydowns (Bombadil's key presses carry no modifiers), and some focus losses with them don't happen with real keys. Two are by design: a pane popped out takes focus to its own window, and closing the palette puts focus back where it was, even on the page.
- The address trails a change that adds no history entry (a resize, a maximise, a tab chosen) by up to 250 ms (`url/sync.ts`), so a reload in that window reopens the address before it, and tabs clicked faster than that trip `sameRoomSamePanes`.
- At phone width the switcher moves focus and leaves the address alone, and a curated page's Single or Split view is the person's saved choice: neither is in the link.
- Tab past the last control leaves the page.
- Listener and node counts in the trace rise with what is open, and with garbage not yet collected: judge a leak by repeating the same actions with a forced collection, not from the trace.

## How work is done

- **One branch per piece of work, in its own worktree** (`git worktree add .claude/worktrees/<name> -b <name>`), so several pieces of work and their dev servers never share a checkout. Never remove a worktree that isn't yours.
- **Test first.** A bug is first reproduced by a failing test, beside the code it covers (`packages/*/tests`, an example's `e2e/`, or the docs' tests); then it is fixed, and the test passes. A new behaviour lands with its test.
- **Small, focused commits**, staged by path (`git add <paths>`, never `-A`), with plain messages that say what changed and why.
- **Every public name has a consumer.** A value, an option or a type an app can reach is used for real by one of the examples (their tests count; the docs and the packages' own tests don't), or the `consumers` gate fails. A new name lands with its use in the example it belongs to; a name no example would ever use is a proposal to cut it, never an allowlist entry.
- **Comments say why, not what.** Every export has a doc comment: it is what an editor shows on hover, and the docs' reference tables are checked against it. Inside a function, a comment explains what the code can't (a reason, a constraint, a browser's quirk); one that repeats the next line goes. A comment that names a review finding says what it guards against too, so it reads without the review.
- **Decisions are written down.** A choice someone would otherwise ask about goes in [docs/DECISIONS.md](docs/DECISIONS.md), dated, with the reason. A change to the public API also updates [docs/MIGRATION.md](docs/MIGRATION.md).
- **Breaking changes are announced** to the apps that use Jali before they merge.

## How changes land

- **master only changes by pull request.** Its ruleset requires one, with **CI passed** green, and refuses force-pushes, deletion and merge commits. Every push to master deploys the site, so nothing reaches it unreviewed.
- **Pull requests merge by rebase**, so each small commit lands on master as it was written, and the history stays a straight line. A stack of pull requests (each based on the one before) is rebased onto master after the one below it merges: `git rebase --onto origin/master <old base> <branch>`.
- **A change people will notice adds a line to [CHANGELOG.md](CHANGELOG.md)** under "Unreleased", in the same pull request.
- **Dependabot** opens a pull request each Monday for npm packages (minor and patch updates together; each major on its own) and for the actions the workflows use, and at once for a security alert. Each goes through CI like any other.
- **Actions are pinned to a commit**, with the version in a comment (`uses: actions/checkout@<sha> # v4.4.0`); the repository refuses a workflow that uses an action by tag. Dependabot keeps the pins current.
- **A security problem is reported privately**, as [SECURITY.md](SECURITY.md) says, never in an issue.

## Releases

A page about something not on npm yet says **New in `<version>`**, naming the release it will be in. That stays true once it is out, so a release has no wording to change, and `docs-check` lets such a page import an entry the released package lacks. Keep benchmark version labels tied to the build that was measured. Run `pnpm agent-docs` after changing the package version or guides and include the generated manual in the release commit.

1. On a branch, set the version in `packages/jali/package.json`, turn CHANGELOG.md's "Unreleased" into `## <version> · <date>` (with an empty "Unreleased" above it), and merge it.
2. Tag master's commit and push the tag: `git tag v<version> && git push origin v<version>`.
3. The Release workflow (`.github/workflows/release.yml`) checks that the tag, the package's version, master and the changelog agree, runs every gate, and packs `jali-layout`. It then waits in the `npm` environment for the owner's approval.
4. Approved, it stages that tarball on npm by trusted publishing, with provenance (no npm token exists anywhere), and makes the GitHub Release from the changelog's section. A version with a hyphen (`0.2.0-rc.1`) goes to npm's `next` tag.
5. The owner approves the staged version on npm (npmjs.com, or `npm stage approve <stage-id>` with 2FA), and only then is it published.
6. After a stable release is available on npm, update the `jali-release` alias in `apps/playground/package.json` and the lockfile to match that release. Then unpack the published tarball and run `node tooling/released-api.mjs <unpacked-package-directory>` from the repository root. Run `pnpm exec vp fmt tooling/released-api.json` and `node tooling/docs-check.mjs`. Commit the snapshot so the site links to the new guides and checks imports against that release.

Tags `v*` can't be moved or deleted once pushed: a mistake is fixed by the next version, never by retagging.

## Docs

- Every page is MDX in `apps/docs/src/docs`. A code sample that must stay true is a real file in `apps/docs/src/samples`, imported with `?raw`, and typechecked. A short block in a page is typechecked too, by `docs-check`, with the names in `apps/docs/src/samples/prelude.d.ts` in scope; a block that can't stand alone says `nocheck` in its meta.
- A new export needs a reference entry (`<Entry name="…">`), or `docs-reference` fails. A `<Params>` table is compared with its type by `docs-check`.
- After changing a page, run `pnpm agent-docs` and commit `packages/jali/docs` with it.
- Write plainly: short sentences, the answer first, no marketing words. Say "Jali", "panes" and "the layout" for what a person sees, and "the instance" for what `createJali` returns. British spelling (colour, maximise).

## Code quality

`pnpm fallow` (a gate of `pnpm verify`) reads the whole repo as one import graph, with `.fallowrc.json`:

- **The layering is enforced.** `@jali/core` imports nothing of the repo's and never React (`tooling/fallow/rules.json`); `@jali/react` reaches core only through core's entry files; the examples and the docs import `jali-layout` and its subpaths, never `@jali/*` or a path into `packages/`. A file that must cross a boundary says so at its top, with the reason (`// fallow-ignore-file boundary-violation -- …`).
- **No import cycles, no unused files, exports, types or dependencies, no unlisted dependencies.**
- **No new duplication, and no new function over the complexity limits** (cyclomatic 20, cognitive 15).
- **What was here before fallow came in is in `tooling/fallow/`** (`dead-code.json`, `dupes.json`, `health.json`), and it only shrinks: fixing a finding without running `pnpm fallow:prune` fails the gate (a stale entry), and a change that adds an entry fails it too (compared with master's). Never re-save a baseline to make the gate pass.
- **Mutation testing on core:** `pnpm mutation:core` changes each line of `packages/core/src` that differs from origin/master in small ways and runs core's tests on each; a change no test fails on survives, and shows what the tests don't check. CI runs it on pull requests that change core and reports the score (no floor yet). It is slow: give it `--time-budget 10m` locally.
- To see why something is flagged: `pnpm exec fallow dead-code --trace <file>:<export>`, `pnpm exec fallow explain <issue-type>`, `pnpm exec fallow health --targets` for what to refactor first.

## Speed budgets

Two tests hold Jali's speed, each judged against a reference job timed in the same run, so a busy machine doesn't fail
them: fitting (`packages/core/src/layout/test/fit-scale.test.ts`: 200 panes, and how the cost grows) and an action
(`packages/core/tests/action-cost.test.ts`: the mix a person makes all day, on 40 panes, from the call to its events).
How often parts re-render is held by `packages/react/tests/render-counts.test.tsx`. Raising a speed budget needs the
owner's approval, as a size budget does.

## Size budgets

`tooling/size.mjs` holds a gzipped budget for every scenario (the floor, each feature on its own, the full app) and a list of files each must not ship. Budgets sit about 5% above what ships.

- **A change that goes over a budget fails `pnpm verify`.** Make the change smaller, or move the new code behind a feature.
- **Raising a budget needs the owner's approval.** Ask with the numbers before and after and the reason, and record the approval in docs/DECISIONS.md. Never raise a budget to make a gate pass.
- Lowering a budget after a real saving is welcome.

## Measuring large workspaces

Run `pnpm build:packages` and then `node tooling/workspace-bench.mjs` with Playwright Chromium installed. Pass a different dist directory as the first argument to compare builds. Set `COUNTS=100,500` to select pane counts and `CYCLES=10` to repeat teardown. Each JSON line covers one tab stack or folding row. Compare medians across several runs on the same machine. Chromium task times include automation overhead. Heap deltas after forced collection include browser warm-up. The benchmark checks editor renders, but timing and heap values are diagnostic only.
