# Migrate to Jali

Move one screen at a time. Keep your data and editors, replace the layout, then test how it behaves at different widths.

Pick one screen where people use two documents together. Keep your editor, data loading and save command. Replace the code that decides where each editor appears. Leave the original screen available until you have tested the switch back.

- [Dockview](migrate/dockview.md): Turn panel IDs and relative placement into pane references and actions.

- [FlexLayout](migrate/flexlayout.md): Translate a model of rows, tabsets and tabs into layout builders.

- [Golden Layout](migrate/golden-layout.md): Move React editors out of container callbacks and into a single React tree.

- [React Resizable Panels](migrate/react-resizable-panels.md): Turn a fixed split into panes that fold into tabs when space runs out.

## Decide what to carry over

Start by separating three values that often look identical in a demo. Imagine opening a document called Draft and renaming it Proposal.

| Value | Example | What happens on rename |
| --- | --- | --- |
| Document ID | `note({ id: "doc-42" })` | Your editor still loads document 42. |
| Pane ID | `pane(ref, { id: "left" })` | Code that targets the left pane can still use `"left"`. |
| Title | `Draft` | The label changes to Proposal. |

A [pane kind](get-started/key-concepts.md#kind) connects a document reference to your React component. Give the pane itself an ID when you need to target it, for example to restore the selected tab. Otherwise Jali can generate one.

Each guide includes a small React example for `jali-layout@0.3.1` and a link to the original code. The playground adds illustrations and sample text to the same layout. The code below each playground link uses plain text areas so you can swap in your own editor.

[Run the example in a new project](get-started/quickstart.md#run-the-example) or render `JaliRoot` inside your existing React tree. Create the instance once per screen. The text areas in these examples keep text while mounted and lose it on reload.

## Move saved layouts safely

1. **Read the old layout without changing it.** Extract document IDs from your existing model. Check access before loading each document and skip deleted records. Keep private data and access tokens out of params.
2. **Rebuild the part you support.** For a split with Draft on the left and Review on the right, build `row(draft, review)` from their refs. If only one survives, use that ref as the layout. If neither survives, open your usual starting screen.
3. **Save new changes separately.** Give the instance a new ID, such as `"editor-jali"`, and [enable `persistLayout()`](recipes/save-dashboard.md). Keep the original layout under its old key. Continue saving document text through your app.
4. **Test the return path.** Move a divider in Jali and reload. Switch back to the old screen and check its original arrangement. Make sure both screens open the latest saved document.

## Test one real workflow

Type in two editors and move the divider. Press F6 to move focus between panes. Narrow the layout until only one editor fits, switch to the other editor and widen it again. Check the text and focus in both.

Before retiring the old screen, try closing a pane with [unsaved changes](recipes/preserve-state.md). Test any floating windows, custom menus and keyboard shortcuts your users rely on. The examples cover the main window only.

Already using Jali? See [Upgrading](get-started/upgrading.md) for changes between releases.
