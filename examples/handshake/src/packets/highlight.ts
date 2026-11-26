/**
 * Which field is lit, shared by the panes that show the same packet: the dissection, the bytes and the layers. A field
 * is locked by a click, the keys, or choosing it in another pane, and stays lit; pointing at one previews it over the
 * locked one until the pointer leaves. Transient by design, so it lives here and not in the address or pane state: a
 * reload starts with nothing lit.
 */
import { createStore } from "#src/store.ts";

export interface Highlight {
  /** `capture:n`, so a pane showing another packet ignores it. */
  key: string;
  locked: string | null;
  /** While something is pointed at: its field, or null for bytes no field covers. */
  preview?: string | null;
}

export const highlightStore = createStore<Highlight>({ key: "", locked: null });

export const highlightKey = (capture: string, n: number) => `${capture}:${n}`;

/** The field lit for `key`: the one pointed at, else the locked one. */
export const litOf = (h: Highlight, key: string): string | null =>
  h.key !== key ? null : h.preview === undefined ? h.locked : h.preview;

/** The field locked for `key`. */
export const lockedOf = (h: Highlight, key: string): string | null =>
  h.key === key ? h.locked : null;

/** Lock a field (or nothing), ending any preview. */
export function lockField(key: string, field: string | null) {
  const now = highlightStore.get();
  if (now.key !== key || now.locked !== field || now.preview !== undefined)
    highlightStore.set({ key, locked: field });
}

/** Preview a field over the locked one, or bytes no field covers (null). */
export function previewField(key: string, field: string | null) {
  const now = highlightStore.get();
  if (now.key !== key) highlightStore.set({ key, locked: null, preview: field });
  else if (now.preview !== field) highlightStore.set({ ...now, preview: field });
}

/** The pointer left: the locked field is lit again. */
export function endPreview(key: string) {
  const now = highlightStore.get();
  if (now.key === key && now.preview !== undefined) highlightStore.set({ key, locked: now.locked });
}
