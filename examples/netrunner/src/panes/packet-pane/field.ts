/**
 * The lit field of one packet, as a packet pane's body gets it: what is lit and locked, and the ways to change it.
 * The highlight store's key for the packet is made here, once, so the panes showing the same packet agree on it.
 */
import { useMemo } from "react";
import {
  endPreview,
  highlightKey,
  highlightStore,
  litOf,
  lockedOf,
  lockField,
  previewField,
} from "#src/packets/highlight.ts";
import { useStore } from "#src/ui/lib/use-store.ts";

export interface PacketField {
  /** Changes with the packet: a key for what restarts when another packet is shown. */
  key: string;
  /** The field lit: the one pointed at, else the locked one. An id, or null. */
  lit: string | null;
  /** The field locked by a click, the keys, or another pane. */
  locked: string | null;
  /** Lock a field, or nothing, ending any preview. */
  lock: (id: string | null) => void;
  /** Preview a field over the locked one, or bytes no field covers (null). */
  preview: (id: string | null) => void;
  /** The pointer left: the locked field is lit again. */
  end: () => void;
}

export function useField(capture: string, n: number): PacketField {
  const key = highlightKey(capture, n);
  const lit = useStore(highlightStore, (h) => litOf(h, key));
  const locked = useStore(highlightStore, (h) => lockedOf(h, key));
  return useMemo(
    () => ({
      key,
      lit,
      locked,
      lock: (id) => lockField(key, id),
      preview: (id) => previewField(key, id),
      end: () => endPreview(key),
    }),
    [key, lit, locked],
  );
}
