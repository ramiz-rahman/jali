# Findings: what building Loan review taught us about Jali's public API

Loan review is the curated-page example: one application at a time, with its views as tabs. It is built on the public API alone (`@jali/core`, `@jali/react`). Each finding says what the app wanted, what happened, what the app does instead, and a suggested change. The most important come first. Written 21 Nov 2026, from the quality pass (QUALITY-REVIEW P9, P20, P21).

## 1. A page's `bind` is synchronous

**Wanted.** Bind each application's views to its records in the database: which documents, which checks, which notes.

**What happened.** `definePage({ bind })` must return the views at once. It can't wait for data. Until 20 Nov the app bound its views with a formula copied from the seed generator, so the views and the database could disagree.

**Workaround.** `src/data/parties.ts` reads the facts the binding needs from the database before the page opens, `main.tsx` hands them to `createLoanReview(parties)`, and the page's `bind` closes over them. Jali's unit tests seed the same facts (`packages/core/tests/fixtures/workspace.ts`).

**Suggested change.** Let `bind` return a promise, with the page showing its loading state until it settles, or document "load before `createJali`" as the pattern.

**Now.** "Load before `createJali`" is the documented pattern (21 Nov 2026; DECISIONS says why `bind` stays synchronous: it runs inside every page step, each of which answers and writes the address at once). The Curated pages guide shows it, as `src/data/parties.ts` does it.

## 2. A page's view tabs sit outside every landmark

**What happened.** axe's `region` rule fails on a curated page: the view tabs (`.jali-page-tabs`) aren't inside any landmark, so a screen-reader user who moves by landmarks skips them.

**Workaround.** The Loan review scan leaves that one rule out for the tabs, as Jali's to fix (`examples/loan-review/e2e`).

**Suggested change.** Put the page bar in a named landmark (a `navigation` for the views, or inside the page's region).

**Now.** The view tabs are in a `nav` landmark named "Loan review views" (21 Nov 2026). The scan's `region` exception is gone (`e2e/quality.spec.ts`).

## 3. The page's root is not a part

**Wanted.** Style the curated page's frame (its background and spacing) to match the app.

**What happened.** The page's root is `.jali-page`, a private class, not a documented part.

**Suggested change.** Make the page root a part, like the panes' parts.

**Now.** `.jali-page` is the public part `page` (21 Nov 2026), documented in the Parts reference.

## 4. There is no public icon button

As in Markets and Data Studio: the app has its own `.icon-btn` because `.jali-icon-btn` is private. **Suggested change:** export an `IconButton`.

**Now.** `IconButton` is in `@jali/react` (21 Nov 2026). The queue sheet's close and the shared top bar's Copy link and Settings use it; the shared `.icon-btn` is gone.

## 5. A hidden pane doesn't hear a query it shares

**Wanted.** The header (always on, outside every pane) and the record panes read the same rows: the application, its borrower, its property.

**What happened.** The examples' data hooks pause a hidden pane by turning its query off and unsubscribing it (`examples/shared/src/data/hooks.ts`: `enabled` and `subscribed` follow `paused`). A hidden pane then renders the state its query had when it rendered and hears nothing after. When the header read a record by the same key a hidden pane did, the header's fetch filled the cache, but the hidden pane stayed "loading" until it was shown: its tab showed activity for nothing, and with nobody fetching it could even say the record no longer exists.

**Workaround.** The header reads its rows as queries (`where id`), whose cache entries are its own, not as records (`src/data/hooks.ts`: `useUnsharedRow`, used by `useAssessment`). Overview and the Application view read the same way, and their gates don't depend on those reads.

**Suggested change.** Keep a paused query subscribed but not fetching, or let a paused pane's gate treat "paused, no data yet" as waiting rather than loading or gone.

**Now.** A paused read does no work but keeps listening (23 Nov 2026): the shared hooks stop fetching while a pane is out of sight and stay subscribed to its cache entries, so an answer the header fetched reaches the hidden pane, which shows it when it comes back with no fetch. A hidden pane is notified only when its own entries change, and only Data Studio and Loan review read through these hooks. `useUnsharedRow` is gone; the header reads records like every pane (`src/data/hooks.ts`, `useAssessment`). Tested in `examples/shared/src/data/paused.test.tsx`.

## 6. A command has no keys

**Wanted.** ⌘B collapses the queue and ⌘. collapses the queue and header together (`src/workspace/commands.ts`), each also a ⌘K command, with the key shown beside it.

**What happened.** A `Command` is `{ id, title, group, run }`: it can't carry its keys, and it can't say when it doesn't apply (⌘B does nothing below 768px, where the queue is a sheet). `keyboard.keymap` can bind a host command by id, but the binding then lives apart from the command, and nothing would stop ⌘B on a phone.

**Workaround.** `chrome.ts` hand-rolls a `keydown` handler on the window (`useChromeKeys`, mounted by the header), checks the width itself, prints the keys per platform itself (`KEYS`) and writes them into the commands' titles.

**Suggested change.** Give `Command` optional `keys` (merged into the keymap, which the app can still rebind) and a check that says when it can't run, so the palette greys it out and prints its key, and the app keeps no handler of its own.

**Now.** `Command` has `keys` and `disabled` (23 Nov 2026). The queue's command says `keys: "Mod+B"` and is disabled below 768px with its reason; focus says `keys: "Mod+."`. `useChromeKeys` and `KEYS` are gone: Jali binds the keys, ⌘K prints them, and the collapse button's tooltip reads its key with `useJaliShortcut`. Tested in `e2e/chrome.spec.ts`.

## 7. A link can't ask what following it will do

**Wanted.** Each link's tooltip says what a click does: "Peek at the borrower" when it opens the peek sheet, "Open the borrower beside" when it opens a pane (`src/panes/parts/links.tsx`: `RefLink`).

**What happened.** `usePane().openBeside` decides that itself: a peek in Single view, or when the instance may not open panes (`allow: { open: false }`, the processor persona), and a pane beside otherwise. Nothing public says which it will be before the click. The gate that decides (`can`, `actions/allow.ts`) is internal.

**Workaround.** `useLinkVerb` works the rule out again from the page's mode (`useJaliState`) and the app's own persona (`src/workspace/persona.ts`). That copies Jali's policy, and it stays right only while the two agree: a kind's own `allow`, or a rule Jali adds later, would make the tooltip promise the wrong thing.

**Suggested change.** Let a pane ask before it acts. Either `usePane().linkAction(ref)` returning `"peek" | "beside" | "refused"`, or a public `useCan(step, ...args)` over the same gate the chrome uses. Then the tooltip, an icon or a disabled state reads the same answer the click gets.

## 8. A component outside a pane can't ask whether it is in one

**Wanted.** One set of read hooks for the header and the queue (outside every pane) and for the views (inside one), each pausing while its pane is out of sight.

**What happened.** `usePane()` throws outside a pane (`usePaneContext`), so a hook that both kinds of component call can't read its pane's `paused` itself.

**Workaround.** Each pane kind gives `<Paused value={paused}>` once (`src/workspace/kinds.tsx`), and every hook in `src/data/hooks.ts` reads `usePaused()` (`src/data/paused.tsx`), false outside a pane. Data Studio threads `paused` as a prop instead.

**Suggested change.** Either the examples' shared data layer owns the context (`paused.tsx` moves there unchanged, and `useRows`/`useRecord` read it as their default), or Jali offers a non-throwing `usePane({ optional: true })` or `usePaused()`.

**Fixed in Jali:** `usePaused()` from `jali-layout/react`, the pane's `paused` and false outside a pane. Every hook in `src/data/hooks.ts` reads it; `paused.tsx` and the kinds' `<Paused>` went.
