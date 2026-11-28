/** The button that collapses the queue or the header, and expands it again: one for both, so they read the same. */
import type { ReactNode } from "react";
import { CaretDownIcon, CaretUpIcon, SidebarSimpleIcon } from "@phosphor-icons/react";
import { IconButton, useJaliShortcut } from "jali-layout/react";
import { CHROME_COMMAND } from "../workspace/commands";
import { toggle, type ChromePart } from "./chrome";

/** What each part is called, and its icon open and collapsed. */
const PARTS: Record<ChromePart, { noun: string; open: ReactNode; collapsed: ReactNode }> = {
  header: {
    noun: "the header",
    open: <CaretUpIcon size={14} weight="bold" aria-hidden />,
    collapsed: <CaretDownIcon size={14} weight="bold" aria-hidden />,
  },
  queue: {
    noun: "the queue",
    open: <SidebarSimpleIcon size={16} aria-hidden />,
    collapsed: <SidebarSimpleIcon size={16} aria-hidden />,
  },
};

export function CollapseToggle({
  part,
  collapsed,
  className,
}: {
  part: ChromePart;
  collapsed: boolean;
  className: string;
}) {
  const { noun, open, collapsed: shut } = PARTS[part];
  // The command's keys, when it has any ("" for the header's, which ⌘K runs without a key).
  const keys = useJaliShortcut(CHROME_COMMAND[part]);
  const label = `${collapsed ? "Expand" : "Collapse"} ${noun}`;
  return (
    <IconButton
      className={className}
      label={label}
      title={keys ? `${label} · ${keys}` : undefined}
      aria-expanded={!collapsed}
      onClick={() => toggle(part)}
    >
      {collapsed ? shut : open}
    </IconButton>
  );
}
