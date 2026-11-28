/** The lit field of one packet, as the packet panes read it from the highlight store. */
import { highlightStore, litOf, lockedOf } from "#src/packets/highlight.ts";
import { useStore } from "#src/ui/lib/use-store.ts";

/** This packet's lit field (the one pointed at, else the locked one) and its locked one: ids, or null. */
export function useHighlight(key: string): { lit: string | null; locked: string | null } {
  const lit = useStore(highlightStore, (h) => litOf(h, key));
  const locked = useStore(highlightStore, (h) => lockedOf(h, key));
  return { lit, locked };
}
