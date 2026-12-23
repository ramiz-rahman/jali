# Jali Playground

Run `pnpm --filter @jali/playground dev` from the repository root to work on the editor. Run `pnpm build:site` and `pnpm preview:site` to follow links from the docs to `/apps/playground/`.

The outer layout uses the repository’s Jali Lite. The sandbox and downloaded projects use the npm version pinned to `jali-release`. Update that alias after publishing. The editor loads only on the playground route.

## Adding an example

Import the source and styles as raw text in `src/samples.ts` and give the example a stable ID. Link to `/apps/playground/?example=ID` from its guide. Run `pnpm exec playwright test -c e2e/site playground.spec.ts` to check the published site build.

## Preview boundary

The standalone frame compiles TSX with Sucrase and resolves only the modules and styles listed in `src/preview.ts`: React and everything `jali-layout` publishes except `tailwind.css`, which needs Tailwind. When a release adds an entry, add it there; `playground.spec.ts` fails until you do. Type checking happens in the repository. The sandbox allows scripts and has an opaque origin. Keep it separate from the editor and leave same-origin access disabled. Download the project to try persistent storage, browser history or additional dependencies.

Share links carry both files compressed in the URL fragment. Recipients review them before running. Avoid sharing secrets. The preview resets on each edit and has no CPU or memory quota, so only run code you trust.
