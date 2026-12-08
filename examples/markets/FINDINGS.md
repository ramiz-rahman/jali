# Findings: what building Markets taught us about Jali's public API

Markets is built on the public API alone (`@jali/core`, `@jali/react`). Each finding says what the app wanted, what happened, what the app does instead, and a suggested change. The most important come first. Written 21 Nov 2026, from the quality pass (QUALITY-REVIEW C11, C13, P9, P20, P21).

## 1. A refusal for unsaved work doesn't say how the question ended

**Wanted.** Reset every desk: put the current desk back to its preset and forget the other desks' saved layouts, but only if the reset actually happens.

**What happened.** With unsaved work in a pane, `jali.actions.resetLayout()` returns `{ ok: false, reason: "unsaved" }` and Jali asks the person. The refusal has no promise or callback, so the app can't learn whether the person discarded (the reset then lands) or kept editing (nothing happens).

**Workaround.** `resetAll` in `src/desks.ts` listens for the next `layout` event and infers the answer: the reset landed if the change came from an action, the desk is unchanged, fewer panes are unsaved, and the panes are the preset's own. It works, but it is a guess built from four signals.

**Suggested change.** Give a refusal that asks a question a `settled: Promise<Change | null>`, resolving with the change when the person goes ahead and `null` when they don't.

**Now.** An "unsaved" refusal carries `settled: Promise<ActionResult>` (21 Nov 2026), as "pending" did: `{ ok: true, pane }` when the person discards and the action is made, a refusal (`"kept"`) when not. `resetAll` forgets the other desks when it resolves ok; the inference is gone.

## 2. The `layout` event doesn't say which action caused it

**Wanted.** Tell a reset apart from any other change that happens to land next (finding 1), and generally react to particular actions.

**What happened.** `jali.on("layout", ({ layout, source }))` says whether the change came from an action, a link or history, but not which action.

**Suggested change.** Add the action's name (`"resetLayout"`, `"openBeside"`, …) to the event.

**Now.** The event carries `action?: ActionName` (21 Nov 2026), the name `jali.actions` uses, whether the app or the person ran it; a change made after Discard names the action that asked. Markets' Reset no longer needs it (finding 1's `settled` says whether the reset landed).

## 3. There is no public icon button

**Wanted.** Buttons in the top bar and panes that look and behave like Jali's own header buttons.

**What happened.** Jali draws them with `.jali-icon-btn`, which is private: the class isn't a documented part and can change. Markets used it anyway until 20 Nov.

**Workaround.** Markets and the shared shell have their own `.icon-btn` (`src/styles/shell.css`, `examples/shared/src/shell/styles/shell.css`), copying Jali's look.

**Suggested change.** Export an `IconButton` from `@jali/react`, or make the icon button a documented part with its states.

**Now.** `@jali/react` has `IconButton`, and its button is a public part, `iconButton` (`.jali-icon-btn`), 21 Nov 2026. Reset and the theme toggle are `IconButton`s; the top bar draws the part in its outlined style (`.topbar .jali-icon-btn`), so the app's `.icon-btn` copy is gone. The ⌘K button shows its key as well as an icon, so it stays the app's own (`.palette-btn`).

## 4. The stacked view's divider target covers the pane above it

**What happened.** In the stacked view, a divider's 44px touch target overlaps the last row of the pane above it, so a tap there can start a resize instead of choosing the row.

**Workaround.** None in the app. The shared width sweep (`examples/shared/e2e/quality.ts`) leaves dividers' touch targets out of its "covered" check.

**Suggested change.** Keep the touch target inside the gap, or let a pane's own controls win the overlap.

**Now.** The divider is the room between the two panes, 24px at the default gap, and covers neither (21 Nov 2026). The shared width sweep checks stacked view's divider like any other element now; only a tiled layout's divider, whose hit area reaches 3px over the panes' edges, is still excused.

## 5. Kept stores are checked; preset layouts already were

**What happened.** Markets kept its watchlists, paper book and desk layouts in local storage and trusted what it read back: `markets:lists = {}` crashed the watchlist (C13).

**Now.** Every kept value goes through the shared store (`examples/shared/src/store.ts`): a version and a `parse` per store, falling back to defaults when the data is bad. Every `usePaneState` in Markets passes `parse`. The desks' saved layouts needed nothing extra, because Jali already checks any layout it is given. The Layouts guide now says so (under "Keep each preset as it was left"), so that apps don't add a second check.

## 6. Nothing says when a revealed pane has taken focus

**Wanted.** "Buy LMNA" from a quote brings the blotter forward and puts the cursor in the ticket's quantity, so the person can type the size at once.

**What happened.** Showing the blotter (`focus`, `addTab` or `openBeside`) moves focus into the pane Jali reveals, a moment later. Focus the quantity before then, and Jali's move takes it back to the pane; nothing tells the pane that the move has happened.

**Workaround.** The ticket waits `FOCUS_AFTER_REVEAL_MS` (150 ms) after taking a request, then focuses the quantity (`src/panes/blotter/Ticket.tsx`). It works, but the number is a guess at Jali's timing.

**Suggested change.** Let an action say where focus should land inside the pane it reveals (`focus(id, { within: "[name=qty]" })`), or give a pane an event when it has been focused by an action, so it can move focus inside itself.

## 7. The page's theme waits for `<JaliRoot>`

**Wanted.** While Kraken sends its first prices (a few seconds at most, before the desk opens), the page says what it is waiting for, in the person's theme.

**What happened.** `createJali` reads the person's settings, but Jali writes their theme on `<html>` only once `<JaliRoot>` mounts. Anything the app shows before then is in the page's own theme: index.html's dark, for someone who chose light.

**Workaround.** `main.tsx` puts the theme the setting shows (`shownTheme`, from `jali.get().settings`) on `<html>` before it shows the wait; Jali writes the same value when the desk mounts.

**Suggested change.** Write the page's theme when the instance is made, as its settings are read then, and keep it in step from mount as now.
