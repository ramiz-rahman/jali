# Commands

Look up a command ID, its shortcuts and when you can run it.

Pass a command ID to `runCommand(jali, id)` to run it from code. To [change a shortcut](../guides/commands-and-keys.md#rebind-and-unbind), use the same ID in `keyboard.keymap`. The example assigns a new shortcut to Close and removes the shortcut for splitting down. Both commands remain available.

```ts
import { createJali } from "jali-layout";

createJali({ panes, layout, keyboard: { keymap: { "pane.close": "Mod+K Mod+X", "pane.split.down": null } } });
```

`Mod` is ⌘ on a Mac and Ctrl on Windows and Linux. A key written after a space is a second step: for ⌘K ⌘M, hold ⌘, press K, then M, keeping ⌘ held. ⌘K on its own opens the palette, with the `palette()` feature.

The palette greys out unavailable commands. If you press a shortcut for one, Jali still handles the keystroke and announces the reason when available. “Silent” means there is no announcement. While the palette, Settings or the chooser is open, only the palette shortcut works.

The titles below are for an instance with no curated page. With a curated page, "page" becomes the page's name; "Open …" uses `createJali({ name })`, and without a name the command reads "Leave" and the page's name.

| Command | Title | Mac | Windows and Linux | Refused when |
| --- | --- | --- | --- | --- |
| `palette.toggle` | Open or close the command palette, and start a two-step chord | ⌘K | Ctrl+K | Never. Works with a dialog open too. |
| `pane.focus.next` | Focus next pane | F6 | F6 | Never. Visits every pane on screen in reading order, then the shelf (when shown) and any element marked data-pane-region, then wraps. |
| `pane.focus.previous` | Focus previous pane | ⇧F6 | Shift+F6 | Never. The same cycle backwards. |
| `pane.focus.left` | Focus pane left | ⌘K ⌘← | Ctrl+K Ctrl+Left | Silent when no pane is focused. Does nothing when no pane lies to that side. |
| `pane.focus.right` | Focus pane right | ⌘K ⌘→ | Ctrl+K Ctrl+Right | Silent when no pane is focused. Does nothing when no pane lies to that side. |
| `pane.focus.up` | Focus pane up | ⌘K ⌘↑ | Ctrl+K Ctrl+Up | Silent when no pane is focused. Does nothing when no pane lies to that side. |
| `pane.focus.down` | Focus pane down | ⌘K ⌘↓ | Ctrl+K Ctrl+Down | Silent when no pane is focused. Does nothing when no pane lies to that side. |
| `pane.focus.1` | Focus pane 1 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.2` | Focus pane 2 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.3` | Focus pane 3 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.4` | Focus pane 4 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.5` | Focus pane 5 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.6` | Focus pane 6 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.7` | Focus pane 7 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.8` | Focus pane 8 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.focus.9` | Focus pane 9 | none | none | Never refused. Does nothing when there are fewer panes on screen. |
| `pane.nextNeedsYou` | Go to the next pane that needs you | ⌘K ⌘J | Ctrl+K Ctrl+J | No available pane is waiting for you or reporting an error. |
| `pane.zoom` | Maximise or restore pane | ⇧⌘↵ or ⌘K ⌘M | Ctrl+Shift+Enter or Ctrl+K Ctrl+M | In a curated page in Single, with "Single shows one view: choose it from the tabs…". Silent when no pane is focused, or when only one pane is open and nothing is maximised. |
| `pane.fullscreen` | Full screen pane, or exit full screen | ⌘K ⌘F | Ctrl+K Ctrl+F | On a curated page in Single view. Puts the focused pane on the whole screen, or takes it off. |
| `pane.pop_out` | Pop out pane | none | none | Only with the popOut() feature (jali-layout/pop-out). Silent when no pane is focused, or the browser can't pop out (Document Picture-in-Picture: Chrome and Edge on desktop). When the focused pane doesn't allow it, says so. Opens it in a floating window that stays on top. |
| `pane.tuck` | Tuck pane into its neighbour | ⌘K ⌘[ | Ctrl+K Ctrl+[ | In Single, as for maximise. With no pane focused or recently focused: "No pane focused". A pane in a tab group, already tucked, or a tuck's home: "… is already a tab of …". Not on screen: "… is not on screen". The only pane open or on screen, or no neighbour to tuck into: "… can't be tucked". |
| `pane.putBack` | Put back tucked pane | ⌘K ⌘] | Ctrl+K Ctrl+] | "Nothing is tucked" when no pane is tucked. |
| `shelf.reveal` | Show a pane from the shelf | none | none | Silent when no pane is behind a tab (tucked, folded or an ordinary tab). |
| `pane.resize_mode` | Resize mode (arrows, then Esc) | ⌘K ⌘R | Ctrl+K Ctrl+R | Silent when no pane is focused. When the pane has no divider, the action says "Nothing to resize: this pane has no divider". |
| `pane.close` | Close pane | ⌘K ⌘⌫ | Ctrl+K Ctrl+Backspace | Silent when no pane is focused. With only one pane open: "The last pane stays open"; in a curated page's Single view: "Single shows one view: choose it from the tabs…". In Split view a view is never closed: it goes back to the page tabs, refused with "… is the only view on screen" for the last one. |
| `pane.close_others` | Close other panes | none | none | Silent when no pane is focused. With no other pane it may close: "There are no other panes to close". In a curated page it means Back to the page, refused with "Nothing opened beyond the page" when nothing was opened. |
| `pane.undo_close` | Undo last close or tuck | ⌘K ⌘Z | Ctrl+K Ctrl+Z | "Nothing to restore" when the undo stack is empty. Undoes the last close, close others or tuck. |
| `pane.split.right` | Split right (new pane) | ⌘\\ | Ctrl+\\ | Silent when no pane is focused, or there is no launcher. Where the pane doesn't allow `open`: "Panes can't be opened from … here". |
| `pane.split.down` | Split down (new pane) | ⌘K ⌘\\ | Ctrl+K Ctrl+\\ | Silent when no pane is focused, or there is no launcher. Where the pane doesn't allow `open`: "Panes can't be opened from … here". |
| `pane.split.auto` | Split auto (new pane, by shape) | none | none | Silent when no pane is focused, or there is no launcher. Where the pane doesn't allow `open`: "Panes can't be opened from … here". |
| `pane.move.left` | Move pane left | ⌘K ⇧⌘← | Ctrl+K Ctrl+Shift+Left | Silent when no pane is focused. With only one pane, or no pane to that side: "… can't move left". |
| `pane.move.right` | Move pane right | ⌘K ⇧⌘→ | Ctrl+K Ctrl+Shift+Right | Silent when no pane is focused. With only one pane, or no pane to that side: "… can't move right". |
| `pane.move.up` | Move pane up | ⌘K ⇧⌘↑ | Ctrl+K Ctrl+Shift+Up | Silent when no pane is focused. With only one pane, or no pane to that side: "… can't move up". |
| `pane.move.down` | Move pane down | ⌘K ⇧⌘↓ | Ctrl+K Ctrl+Shift+Down | Silent when no pane is focused. With only one pane, or no pane to that side: "… can't move down". |
| `pane.move.out` | Move pane out of the row | none | none | Silent unless the focused pane is in a row that scrolls sideways (`row({ scroll: "x" }, …)`). Takes it out beside the row, on the side it is nearer on screen: "… moved out of the row". |
| `pane.swap` | Swap with next pane | none | none | Silent when no pane is focused or only one pane is open. |
| `pane.merge` | Add to tabs of… | ⌘K ⌘G | Ctrl+K Ctrl+G | Only with the chooser() feature (jali-layout/chooser). Silent when no pane is focused, or there is no other pane or stack on screen to join. Opens the "Add to tabs of…" chooser. |
| `pane.unmerge` | Move out of tabs | ⌘K ⇧⌘G | Ctrl+K Ctrl+Shift+G | Silent unless the focused pane is in a tab group made by the person (not one the layout folded). |
| `tab.move.left` | Move tab left | ⌘K ⇧PageUp | Ctrl+K Shift+PageUp | Silent unless the focused pane is a tab in a group made by the person or the app. At the start of the strip: "… is already the first tab". |
| `tab.move.right` | Move tab right | ⌘K ⇧PageDown | Ctrl+K Shift+PageDown | Silent unless the focused pane is a tab in a group made by the person or the app. At the end of the strip: "… is already the last tab". |
| `pane.rename` | Rename pane | F2 | F2 | Only with the rename() feature (jali-layout/rename). Silent unless its `can` allows the focused pane. Opens the rename field on its tab or title. |
| `stack.new-tab` | New tab here | none | none | Silent when no pane is focused, or there is no launcher. Where the pane doesn't allow `open`: "Panes can't be opened from … here". |
| `layout.preset.<id>` | Layout: Orders | none | none | Never. One command per preset, titled "Layout: <label>". |
| `layout.reset` | Reset layout | none | none | Silent without presets. Rebuilds the preset last chosen. |
| `layout.auto` | Arrange panes automatically | none | none | On a curated page, on a phone (one pane at a time), or with one pane. Arranges every pane from the room and the kinds' sizes; Back undoes it. |
| `layout.copy_link` | Copy link to this layout | none | none | Never. Copies store.href() and says "Link copied", or "Couldn't copy the link" when the clipboard refuses; says nothing where there is no clipboard API. |
| `page.back` | Back to page (close opened panes) | none | none | Silent unless a curated page is open. With no panes opened from links: "Nothing opened beyond the page". |
| `page.reset` | Reset layout to its design | none | none | Silent unless a curated page is open in Split view. |
| `page.single` | Single view: one view at a time | none | none | Silent unless a curated page is open in Split view. |
| `page.split` | Split view: views side by side | none | none | Silent unless a curated page is open in Single view. |
| `page.open` | Open page | none | none | Silent while the page is open, or when there is no curated page. |
| `page.leave` | Open Notes | none | none | Silent unless a curated page is open, and in a page-only app (no presets). |
| `peek.close` | Close peek | none | none | Silent when no peek is open. |
| `peek.open_beside` | Open peek beside | none | none | Silent when no peek is open. Where the pane the peek came from doesn't allow `open`: "Panes can't be opened from … here". In a curated page's Single view: "Single shows one view: choose it from the tabs…". |
| `settings.open` | Open settings | none | none | Only with the settings() feature (jali-layout/settings). Never refused there. |
| `settings.centre_drop.toggle` | Switch centre drop (swap ↔ tab) | none | none | Never. |

## Keys that are not commands

- **Esc**, after the focused content has had it: closes the peek, else leaves maximise.
- **Resize mode** (`pane.resize_mode`): the arrows move the divider nearest the pane on that side, Shift for bigger steps; Esc or Enter leaves.
- **In content marked `data-pane-keys="content"`** (an editor), the instance takes only F6 and Shift+F6, so focus can always leave.
- Single character keys, ⌘Z or Ctrl+Z, Enter, Space and the first Esc belong to the focused content. A binding of a single character key with no Mod, Ctrl or Alt is refused when the keymap is made.
