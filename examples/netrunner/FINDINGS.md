# Findings: Netrunner

What Jali, or building Jali with CyberSpec, made hard. Each entry: what we wanted, what got in the way, what we did.

## Readability (the whole app)

- **Wanted:** text that reads calmly for a long session, in CyberSpec's look. **In the way:** the kit derives
  `--cy-ink` and `--cy-ink-mute` from the accent, so every label, list title, note and table cell came out red, which
  reads as an error and tires the eye. **Did:** neutral inks in `tokens.css` and `light.css`; the accent is left to
  frames, controls' edges, the active state and focus.
- **Wanted:** lesson paragraphs that are easy to read for twenty minutes. **In the way:** CyberSpec has one face,
  Rajdhani, a narrow display face with a small x-height; at body size a paragraph of it is hard work. **Did:** prose
  that is read as sentences (lesson steps, the lab and try-it cards, the self-check, glossary definitions) is set in
  Atkinson Hyperlegible Next at 16px, 1.65 leading, 64ch measure, in the reading ink rather than the brightest.
  Headings, labels, badges and controls stay in Rajdhani, so the skin looks the same.
- **Wanted:** one type system across the app. **In the way:** CyberSpec upper-cases units, table cells, select values
  and list meta (so "Home-5G" read "HOME-5G", and "Mbps" read "MBPS", which is a different unit); its micro-print is
  8px; it names "JetBrains Mono Variable" first and uses mono at 600 and 700, weights the app hadn't loaded, so they
  were synthesised; and its panel titles are 17 or 18px depending on the variant. **Did:** case is never transformed
  on data or units; `--cy-text-micro` is the app's 11px floor; `--cy-mono` is the app's mono, with 600 and 700
  loaded; one panel-title size. The rule is written at the top of `tokens.css`: a word or label is Rajdhani, a
  sentence is the reading face (16px in lessons, 14px in panes), a value someone might copy is mono.
- **Wanted:** the focused pane, the chosen tab and ⌘K's cursor in the theme's colour. **In the way:** nothing; Jali
  derives its focus ring and tints from `--jali-accent`. **Did:** set it from the accent on the skin.
- **Wanted:** plain figures. **In the way:** `Readout` defaults to `tone="signal"`, so every count was cyan and colour
  stopped meaning anything. **Did:** signal-toned readouts take the reading ink; yellow is kept for something to
  watch (CGNAT, a silent hop, no ARP reply).
- **Wanted:** keyboard keys that are discoverable without crowding the pane. **In the way:** `KeyHint` rows sit in
  the layout as text and read like extra buttons ("Previous ← Back → Next Next"). **Did:** no hint rows; the keys
  are in `aria-keyshortcuts`, tooltips and ⌘K.
- **Wanted:** lists of titles that scan. **In the way:** `ItemList` names are tracked upper case. **Did:** sentence
  case for item names, app-wide in `parts.css`.

## The pane frame

- **Wanted:** Jali's panes in CyberSpec's frame: a spine, one line round bar and body, a cut corner, tabs as the
  kit's cut keys, the focused pane lit. **In the way:** Jali draws the pane, so the kit's `data-frame` can't be put on
  it, and the recipe is written again in `shell.css` against Jali's parts. Most of what it needs is public
  (`.jali-pane[data-focused]`, `.jali-pane-header`, `.jali-pane-content`, `.jali-tab-item`,
  `.jali-tab[aria-selected]`, `[data-tucked]`, `[data-folded]`, `.jali-follow-toggle`, `.jali-tab-more`). Four
  hooks are not: `.is-bare` (a pane drawn without its island, as on a phone or full screen: `data-alone` and
  `data-full-screen` don't cover the setting that turns islands off), `body.jali-pane-dragging` (a drag under way,
  which unlights the focused frame so only the drop target is lit), and `.jali-grip`, `.jali-tab-fold-mark` and
  `.jali-tab-sep`, the bar's inner marks, recoloured to the bar's ink. **Did:** used them, in `shell.css` only. A
  pane attribute for "framed" and a layout attribute for "dragging" would make the frame public-API only.
  **Now (27 Nov 2026):** both are public parts: `.jali-pane[data-framed]` and `[data-jali][data-dragging="pane"]`
  (`row` or `column` for a divider). `shell.css` uses them in place of `.is-bare` and `body.jali-pane-dragging`, with
  the same pixels at 1440, mid-drag and on a phone. `.jali-grip`, `.jali-tab-fold-mark` and `.jali-tab-sep` are still
  private.
- **Wanted:** a frame that marks the pane being worked in without outshouting it. **In the way:** the kit's titled
  panel fills its bar with the accent; on every pane at once the focused bar was the loudest thing on screen, and the
  4% and 12% accent washes on every body and bar turned daylight pink. **Did:** neutral bar and body; the focused
  pane's line, spine and a light wash of the accent on its bar; daylight's decorative line (`--cy-line-deco`) is a
  cool neutral. The solid accent is kept for the chosen layout and the buttons that act.

## Setting up CyberSpec

- **Wanted:** CyberSpec's components inside a Jali example, installed the way CyberSpec documents (shadcn registry).
  **In the way:** the installer writes imports through an `@/` alias, which would have to be mapped repo-wide, and
  its files import with `.ts`/`.tsx` extensions. **Did:** aliases set to `#src/*` (package.json `imports`, which
  TypeScript and Vite resolve with no config), and `allowImportingTsExtensions` in the root tsconfig.
- **Wanted:** the vendored source to pass the repo's strict checks. **In the way:** about 70 errors under
  `noUncheckedIndexedAccess` (most in the map and globe). **Did:** minimal guards and defaults in the vendored files.
- **Wanted:** light and dark, as every example has. **In the way:** CyberSpec ships a dark skin only. **Did:** a
  daylight skin in `src/styles/light.css`, set on CyberSpec's surface and ink tokens.
- **Wanted:** no request to a font service. **In the way:** the installer adds a Google Fonts `@import`. **Did:**
  removed it; Rajdhani and the Atkinson Hyperlegible faces come from `@fontsource`.
- **Wanted:** a page that doesn't load what it won't play. **In the way:** `lib/sound.ts` imports its recordings
  (`lib/sound-samples.ts`, 631 KB of base64 PCM) with the page, about half of the app's gzipped script, and sound is
  off until someone turns it on. **Did:** one change in the vendored `sound.ts`: the recordings load the first time
  sound is on (a recorded cue asked for before they arrive is skipped). The recordings themselves are as CyberSpec
  ships them. For CyberSpec: a registry that loads on first play would spare every app that leaves sound off.

## Measure

- **Wanted:** one readable type scale for the connection and probe tools at phone width. **In the way:**
  CyberSpec's decorative `Panel` codes use 8px micro-print and mixed ink that fails contrast in both themes.
  **Did:** mapped the kit's type tokens to the app's (`--nr-*`, once `--hs-*`) within these panes and gave panel codes the normal muted ink;
  vendored components are unchanged.
- **Wanted:** compact selectable latency series with sample counts. **In the way:** `HexStat` is always a button,
  so using it as a passive statistic would imply an action. **Did:** made its three nodes switch the signal graph
  between idle, download-loaded, and upload-loaded samples, with the selected state identifying the series.
- **Wanted:** a transfer ledger with no implied bulk operation. **In the way:** `DataTable` always includes
  row-selection checkboxes and an "N of M selected" footer. **Did:** hid both with CSS in `live.css`, as the scan
  tables do; the result is the largest completed size, not a selected row.
- **Wanted:** browser timing phases without disturbing other panes' performance entries. **In the way:** the
  development module graph can fill the browser's Resource Timing buffer before a run. **Did:** observed each
  request's completion with `PerformanceObserver`, without clearing the shared buffer; timing remains marked
  unavailable when Timing-Allow-Origin does not expose it.

## The course (lessons, lesson, glossary)

- **Wanted:** a lesson pane that changes its own `step` param, so the step is in the address. **In the way:** no
  documented way for a pane to change its own params; `openHere` is documented as "show another object in this pane".
  **Did:** `openHere(lesson({ id, step }))`. Checked in the browser: the pane stays a follower of the outline
  ("Following", not "Kept"), the address changes, and the tool panes linked to the lesson keep following it. It
  works; it should be written down as the way a pane steps through its own object.
- **Wanted:** a preset that names tool panes of another area by plain ref. **In the way:** while the kinds were not
  registered, clicking the layout did nothing at all: no console message, no toast. The top bar's select then warned
  that its value "stayed". **Did:** nothing in the example; a preset naming an unknown kind should say so.
- **Wanted:** CyberSpec's item list for the outline of nine long lesson titles. **In the way:** the name column is
  one line with an ellipsis, the meta column is 10px (under the app's 11px floor) and disappears below 260px.
  **Did:** overrides in `course.css` that let the name wrap and put the meta under it, at the app's micro size.
- **Wanted:** paragraphs of prose in CyberSpec's ink. **In the way:** `--cy-ink` is the accent (a saturated red in the
  dark skin and a dark red in daylight), fine for labels and unreadable for a page of text. **Did:** lesson and
  glossary text use `--cy-ink-hi`; the accent stays on headings' kickers, buttons and the kit's own parts.
- **Wanted:** a Collapsible whose label is a question with `code` in it. **In the way:** `label` is a plain string.
  **Did:** the question is rendered above a Collapsible labelled "Show the answer".
- **Wanted:** a visually hidden class for the "(open in the glossary)" text on a link. **In the way:** the kit has
  only the `data-sr-only` attribute, scoped to its own components, and the app had no `.sr-only`. **Did:** used the
  attribute.
- **Wanted:** the course to open in the lesson, not its outline, so a phone shows the lesson first. **In the way:**
  Jali focused the first pane in the tree, and a preset could not name another (only its order, which is also where
  the pane sits). **Did:** added `focus` to `PresetOptions` in Jali (the pane people start in; a phone shows it),
  and every layout here names one: the lesson, the packet list, the connection, the Wi-Fi scan.
- **Wanted:** a step to bring forward the tab it talks about (Layers for the layers, Ladder for the ladder).
  **In the way:** `jali.actions.focus` shows a tab but also moves keyboard focus into it, which would take ← and →
  away from the lesson; nothing shows a tab and leaves focus where it is. **Did:** the lessons name the tab ("the
  Bytes tab beside this lesson") and the reader opens it; `workspace.test.ts` checks every pane or tab the prose names
  is in the course layout. A `show(pane)` that only chooses the tab would let a step do it.
- **Wanted:** a glossary lookup that leaves the lesson's measure alone. **In the way:** nothing: opening the glossary
  beside the lesson split the screen into four narrow columns, and Jali's peek sheet is made for a glance. One
  surprise: `openHere` is refused in the sheet, so a term's related terms did nothing there. **Did:** `peek` from the
  lesson, and the glossary moves the sheet with `peek` when `inPeek`.
- **Wanted:** three tabs (Layers, Bytes, Ladder) under the packet in the course. **In the way:** the strip showed
  "+1" with the last tab faded although all three fit (385px of tabs in a 401px bar). Once the strip overflows, as it
  can for a frame before the fonts load, the overflow button takes 44px of it, so it never measures as fitting again;
  choosing another tab measures afresh and the button goes. **Did:** shorter titles (`Bytes · #4`, as the dissection
  heads a packet) and a narrower outline, which give it room. The latch was Jali's, and is fixed there
  (`TabStrip.tsx`): a strip is measured with the button's room given back, so tabs that fit without it let it go.

## Scans (Scans, Wi-Fi, Devices, Path)

- **Wanted:** a read-only table of devices and networks. **In the way:** CyberSpec's DataTable always draws a
  selection column and an "N of M selected" footer. **Did:** hid both with CSS in `scans.css`; the tables are read, and
  sorted by their headings.
- **Wanted:** a tooltip on a badge that explains it ("Private MAC"). **In the way:** the kit's Tooltip warns in the
  console that the trigger has no accessible name unless the child is interactive (a Badge is a span). **Did:** used
  the `title` attribute, and put the same explanation in text on the page, since a tooltip is never the only place
  to say something.
- **Wanted:** SVG labels that stay at the type scale at 360px. **In the way:** a scaled viewBox shrinks text below
  11px. **Did:** the channel map re-measures its width and draws in real pixels.
- **Wanted:** the Scans list to drive three followers of different kinds. **In the way:** nothing, but `selects`
  names one kind, so the list does not use it; each row reports `select(ref of its own kind)` and the pane of that
  kind follows. Worked as the docs say.
- **Wanted:** panes that open each other without an import cycle (Scans opens Wi-Fi; Wi-Fi's empty state opens
  Scans). **Did:** plain refs in `scans/refs.ts`.

## Packets (packet list, dissection, bytes, layers, ladder, compare)

- **Wanted:** a packet list of thousands of rows in seven columns, drawn only where it is in view. **In the way:**
  CyberSpec's DataTable always adds a selection column and draws every row; ItemList has four fixed columns and
  draws every row too. Neither takes a row renderer or a window. **Did:** a listbox of absolutely placed rows of my
  own (`panes/packets/`), in the kit's tokens, with `aria-setsize`/`aria-posinset` and the cursor's row always
  drawn so `aria-activedescendant` never points at nothing.
- **Wanted:** the dissection as CyberSpec's Tree, read in the case it was written in. **In the way:** the tree sets
  rows in upper case with wide tracking and its meta at 10px (under the 11px floor); labels are plain strings, so a
  row can't carry its layer's colour or a warning glyph; and there is no pointer-hover callback (only `onHighlight`,
  for the keyboard), so hovering a field can't light its bytes. **Did:** the SDK's headless tree
  (`@ui-sdk/react/tree`, `panes/packet/dissection-tree.tsx`), which CyberSpec's is drawn on: the same keys and ARIA,
  with rows of our own markup styled in `styles/panes/packet.css`.
- **Wanted:** no axe violations. **In the way:** an open branch fails `label-content-name-mismatch` (WCAG 2.5.3):
  the treeitem is named by its row (`aria-labelledby`), and the ARIA tree pattern puts its children inside it, so
  axe counts their text as the branch's label. The name is the row people see, so nothing a speech user says misses
  it: it is axe misreading the pattern, and it is the same in any ARIA tree. **Did:** an `axeKnown` entry for that
  rule on open branches only (`e2e/quality.spec.ts`), so axe still checks everything inside them; the shared
  `KnownViolation` takes a selector the node matches, as the SDK's item ids are generated. Closed rows failed the
  same rule for a reason of ours: a row's parts had no spaces between them, so its name read "HTTPGET /"; they do now.
- **Wanted:** the dissection's open branches to stay open as the pane follows the list from packet to packet (open
  TCP options on one packet, see them on the next). **In the way:** `usePaneState` belongs to the object shown, so
  every follow step drops it, as documented. **Did:** React state keyed by field ids, which are the same for a
  protocol in every packet (`tcp.options`); it survives following but not a reload.
- **Wanted:** clicking an arrow in the ladder, which follows the packet list, to move the list's cursor so every
  follower moves. **In the way:** `PaneProps.select` reports the ladder's own selection, which only its own
  followers see; nothing in the props says "select on the pane I follow". **Did:** `jali.actions.select(node.linkedTo,
  ref)` when the source's kind `selects` packets (`jali.env.kinds.get(kind)?.selects`), else `select(ref)`
  (`selectUpstream` in `panes/lab.ts`), and the ladder reads the source's selection with
  `useJaliState((s) => s.selection[linkedTo])` to mark the current arrow. It works; it took reading the core types.
- **Wanted:** a source pane (a lesson, the packet list) to know whether anything beside it shows what it selects,
  and to open a pane when nothing does. **In the way:** no hook answers "which of my followers would show this
  ref"; the parts exist (`model.panes` with `linkedTo`/`follows`, `model.visible`, `jali.env.kinds.follow`) but
  every app must put them together. **Did:** `useLab` and `openFollower` in `panes/lab.ts`, asking each
  visible follower's kind through `env.kinds.follow`, so no pane keeps its own list of which kinds show what. A
  `useFollowers(nodeId)` in Jali would make this one line. **Now (27 Nov 2026):** `useFollowers(id)` is in Jali;
  `useLab` reads `useFollowers(node.id)` (each pane's `ref.kind` and `where`), and its own selector and equality
  are gone. Whether a follower's kind shows a ref still asks `env.kinds.follow`, behind `jali-layout/adapter`.
- **Wanted:** the lab's panes to say when the lesson's step is about something they can't show (a Wi-Fi step, with
  the packet, its bytes and its ladder beside it). **In the way:** Jali's toggle said **Following** whatever the
  list had selected, and its "Not in the current results" note only reached a follower of the selected kind, so the
  bytes and the ladder of a filtered-out packet said nothing. **Did:** fixed in Jali (`pane/FollowControl.tsx`): a
  follower whose kind can't show the selection says **Holding** instead of **Following**, dashed
  (`data-follow="idle"`), and its tooltip names what it can't show; the note goes to every follower showing its
  kind's view of the selection. A dashed **Following** alone read as following. And a follower in a group of tabs had
  no toggle at all (the header held only the tabs), so the Layers tab under a Wi-Fi step said nothing and couldn't be
  kept: the shown tab's toggle now sits after the tabs, its icon alone while following.
- **Wanted:** a step about Wi-Fi, a probe or the connection to show that tool in the lab's place, where the packet
  is, not as a fourth column that squeezes the lesson. **In the way:** only a follower moves without taking focus or
  adding a history entry, and a follower keeps its kind. `openHere` on the packet pane takes focus (so a step can't
  do it by itself: ← and → would stop reaching the lesson), and `setLayout` adds a history entry per step. **Did:**
  the person asks: "Show in the lab" puts the tool in the packet's place with `openHere` (`LAB_PLACE` in
  `panes/lab.ts`), and a later step about a packet offers to put the packet back. A follower that could take
  another kind (show whatever its list selects) would let the step do it, with no click.
- **Wanted:** a pane title for a capture opened from a file. **In the way:** `title(params)` sees only the id
  (`file-…`), not the file's name, which is known once it is read. **Did:** `useTitle` in the list once it has loaded.
