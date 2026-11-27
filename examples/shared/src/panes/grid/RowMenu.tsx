/**
 * A row's menu: Open beside, Peek, Copy ID. Jali's own `Menu` gives it the keys (↓ ↑ Home End, Enter or Space, Esc
 * gives focus back, Tab or a press outside closes), its place inside the window and Jali's layer over the panes;
 * Jali's menu classes draw it as Jali's menus are drawn.
 */
import { keyHint } from "jali-layout";
import { Menu } from "jali-layout/react";
import type { MenuState } from "./Grid";

export function RowMenu({
  menu,
  onClose,
  onOpen,
  onPeek,
  id,
}: {
  menu: MenuState;
  onClose(): void;
  onOpen?: (() => void) | undefined;
  onPeek?: (() => void) | undefined;
  id: string | null;
}) {
  const items: { label: string; hint?: string; run(): void }[] = [];
  if (onOpen) items.push({ label: "Open beside", hint: keyHint("Alt+Enter"), run: onOpen });
  if (onPeek) items.push({ label: "Peek", hint: "Space", run: onPeek });
  if (id !== null)
    items.push({
      label: "Copy ID",
      run: () => {
        void navigator.clipboard?.writeText(id).catch(() => undefined);
      },
    });
  return (
    <Menu
      at={{ x: menu.x, y: menu.y }}
      onClose={onClose}
      className="jali-tab-menu"
      aria-label="Row actions"
    >
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          role="menuitem"
          tabIndex={-1}
          className="jali-tab-menu-item"
          onClick={() => {
            onClose();
            it.run();
          }}
        >
          <span className="jali-tab-menu-title">{it.label}</span>
          {it.hint && <kbd className="jali-menu-keys">{it.hint}</kbd>}
        </button>
      ))}
    </Menu>
  );
}
