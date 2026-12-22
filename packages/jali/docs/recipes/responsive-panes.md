# Adapt a React split view to a phone

Set minimum widths from the content, test folding and restore the split without tracking screen breakpoints.

Start with the narrowest width at which each pane still works. A ticket list might need 240 pixels to show the subject. A reply editor might need 360 pixels to keep its controls usable. Jali uses the space inside the layout, so the same rules work in a sidebar and on a phone.

*Live demo on the site: Drag the edge of the frame. Watch the panes turn into tabs, then widen the frame to bring them back.*

[Edit in Playground](https://jali.ramizrahman.com/apps/playground/?example=fold). Drag the preview divider to see when two 400-pixel editors fold.

## Find a useful minimum

1. Open the [two-editor app](resizable-panels.md) in a wide window.
2. Set `width: { min: 300 }` on the note kind. Both notes use that minimum.
3. Reduce the available width. Two notes need at least 600 pixels plus the divider and any gaps. Below that, Jali folds a pane into a tab.
4. Set the minimum to 380 pixels and repeat. The fold should happen sooner.

If a pane folds while its contents still have plenty of space, lower its minimum. If buttons overlap before it folds, fix the content layout or raise the minimum. Use real labels in the longest language your app supports.

## Test the return trip

Type a draft, narrow the window and switch tabs. Widen the window again. Confirm that the draft is still present and that the panes return to their original positions. Repeat at 200% browser zoom and use only the keyboard to reach each editor.

If the page itself scrolls sideways, inspect the parent grid. A flexible track may need `minmax(0, 1fr)` so the grid can shrink. Check [how Jali chooses a pane to fold](../learn/fitting.md) before adding your own resize listener.
