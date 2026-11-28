/**
 * Where data came from, said the same way in every pane: made up for the example, or measured live. Built on
 * CyberSpec's Badge.
 */
import type { ReactNode } from "react";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";

/** Marks data the app made up, with what it is ("Generated capture"). */
export function MadeUp({ children = "Made up" }: { children?: ReactNode }) {
  return (
    <Badge tone="mute" title="Made up for the example: not recorded from a real network">
      {children}
    </Badge>
  );
}

/** Marks data measured live, with where from ("Live · Cloudflare"). */
export function Live({ children }: { children: ReactNode }) {
  return <Badge tone="signal">{children}</Badge>;
}
