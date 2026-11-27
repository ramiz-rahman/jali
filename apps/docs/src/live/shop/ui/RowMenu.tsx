/**
 * A row's menu, on Jali's own `Menu`: ↓ ↑ Home End move, Enter or Space chooses, Esc closes and gives focus back, Tab
 * or a press outside closes. It opens in Jali's layer, over the panes and in the workspace's theme, and draws with
 * Jali's menu parts, so it looks like Jali's menus.
 */
import { Menu } from "jali-layout/react";

export interface RowMenuItem {
  id: string;
  title: string;
  /** The shortcut that does the same, as the reader's keyboard writes it. */
  keys?: string;
  run(): void;
}

export interface RowMenuProps {
  /** Where it opens, in client pixels: the pointer, or under the row. */
  at: { x: number; y: number };
  label: string;
  /** Groups of items, drawn with a line between them. */
  groups: RowMenuItem[][];
  /** `refocus`: give focus back to what opened it (Esc), rather than leave it where the reader pressed. */
  onClose(refocus: boolean): void;
}

export function RowMenu({ at, label, groups, onClose }: RowMenuProps) {
  return (
    <Menu at={at} onClose={onClose} aria-label={label} className="jali-tab-menu">
      {groups.map((group, g) => (
        <div key={g} role="group">
          {g ? <div role="separator" className="jali-menu-sep" /> : null}
          {group.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="jali-tab-menu-item"
              data-menu-item={item.id}
              onClick={() => {
                onClose(false);
                item.run();
              }}
            >
              <span className="jali-tab-menu-title">{item.title}</span>
              {item.keys ? <kbd className="jali-menu-keys">{item.keys}</kbd> : null}
            </button>
          ))}
        </div>
      ))}
    </Menu>
  );
}
