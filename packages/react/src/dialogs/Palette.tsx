import type { ListedCommand } from "@jali/core";
import { listCommands } from "@jali/core/adapter";
import { useSyncExternalStore } from "react";
import { useStore } from "../state/context";
import { useUi } from "../state/select";
import { ListDialog } from "./ListDialog";
import { closeThen } from "./close";

/**
 * ⌘K: every instance command. People see title, group and shortcut; the stable id lives in data-command-id. While it
 * has just opened, a second ⌘ chord runs a command straight away (⌘K ⌘M); the listed shortcuts teach those chords.
 */
export function Palette() {
  const open = useUi((s) => s.paletteOpen);
  return open ? <PaletteDialog /> : null;
}

/**
 * Where a match goes, lowest first: its title starts with the text, a word in it does, the title has it inside a
 * word, or only the id or group matches. Without it "reset" put "Layout: Edit" (`layout.preset.edit`) first.
 */
function rankCommand(c: ListedCommand, t: string) {
  const title = c.title.toLowerCase();
  const at = title.indexOf(t);
  if (at === 0) return 0;
  if (at < 0) return 3;
  for (let i = at; i > 0; i = title.indexOf(t, i + 1))
    if (!/[\p{L}\p{N}]/u.test(title[i - 1]!)) return 1;
  return 2;
}

function PaletteDialog() {
  const store = useStore();
  // The same array until something it lists changes: focus, the layout, what each pane reports.
  const read = () => listCommands(store.jali);
  const items = useSyncExternalStore(store.subscribe, read, read);
  const close = () => store.run("dialogs.closePalette");
  const t = store.messages.palette;
  return (
    <ListDialog<ListedCommand>
      className=""
      dialog="palette"
      label={t.label}
      inputLabel={t.label}
      placeholder={t.placeholder}
      idPrefix={`${store.dom.id}-cmd-`}
      listId={`${store.dom.id}-palette-list`}
      listLabel={t.listLabel}
      items={items}
      keyOf={(c) => c.key}
      matches={(c, t) =>
        c.title.toLowerCase().includes(t) || c.key.includes(t) || c.group.toLowerCase().includes(t)
      }
      rank={rankCommand}
      itemClass="jali-palette-item"
      itemProps={(c) => ({ "data-command-id": c.id ?? c.key, title: c.reason })}
      disabled={(c) => c.disabled}
      render={(c) => (
        <>
          <span className="palette-title jali-palette-name">{c.title}</span>
          <span className="jali-palette-group">{c.group}</span>
          {c.keys ? <kbd className="jali-palette-keys">{c.keys}</kbd> : <span />}
        </>
      )}
      onChoose={(c) => closeThen(store, close, c.run)}
      onClose={close}
      empty={t.empty}
    />
  );
}
