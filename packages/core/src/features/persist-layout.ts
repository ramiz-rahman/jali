/**
 * `persistLayout()`: keep the layout on this device (in the instance's `storage`), so a reload or a switch between
 * presets brings back how the person left it without putting the layout in the URL. When `urlSync()` is also on and
 * the address already holds a layout, the address wins on load.
 *
 *   createJali({ panes, layout, features: [persistLayout()] });
 *   createJali({ panes, presets, features: [persistLayout({ key: "desk" })] });
 */
import type { Env } from "../env";
import type { Layout } from "../layout/types";
import type { StoragePort } from "../ports";
import type { JaliStore } from "../state/store";
import { showableLayout } from "../actions/layout";
import type { Feature } from "./feature";

export interface PersistLayoutOptions {
  /** Key under the instance's `storage` prefix. Default `"layout"`. */
  key?: string | undefined;
}

interface SavedLayouts {
  v: 1;
  preset?: string;
  layout?: Layout;
  presets?: Record<string, Layout>;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function readPresets(value: unknown): Record<string, Layout> | undefined {
  if (!isRecord(value)) return undefined;
  const presets: Record<string, Layout> = {};
  for (const [id, entry] of Object.entries(value))
    if (isRecord(entry)) presets[id] = entry as unknown as Layout;
  return presets;
}

function readSaved(storage: StoragePort, key: string): SavedLayouts | null {
  const raw = storage.get(key);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.v !== 1) return null;
    const presets = readPresets(parsed.presets);
    return {
      v: 1,
      ...(typeof parsed.preset === "string" ? { preset: parsed.preset } : {}),
      ...(isRecord(parsed.layout) ? { layout: parsed.layout as unknown as Layout } : {}),
      ...(presets ? { presets } : {}),
    };
  } catch {
    return null;
  }
}

function writeSaved(storage: StoragePort, key: string, record: SavedLayouts): void {
  try {
    storage.set(key, JSON.stringify(record));
  } catch {
    /* storage full or unavailable */
  }
}

function restorePreset(store: JaliStore, saved: SavedLayouts): void {
  const hasSaved = saved.preset && store.env.presets.some((p) => p.id === saved.preset);
  const id = hasSaved ? saved.preset : store.get().presetId;
  const candidate = id ? saved.presets?.[id] : undefined;
  const valid = candidate && showableLayout(candidate, store.env);
  if (valid) store.set({ layout: valid, ...(id ? { presetId: id } : {}) });
}

function restoreLayout(store: JaliStore, key: string): void {
  // An address with a layout or preset wins over what was kept on this device.
  if (store.sync?.read(store.env.kinds.registry()) || store.get().page) return;
  const saved = readSaved(store.storage, key);
  if (!saved) return;
  if (store.env.presets.length) return restorePreset(store, saved);
  const valid = saved.layout && showableLayout(saved.layout, store.env);
  if (valid) store.set({ layout: valid });
}

function watchLayout(store: JaliStore, key: string): () => void {
  let prev = store.get();
  return store.subscribe(() => {
    const s = store.get();
    if (s.layout === prev.layout && s.presetId === prev.presetId) {
      prev = s;
      return;
    }
    prev = s;
    if (s.page) return;
    const existing = readSaved(store.storage, key);
    if (s.presetId) {
      writeSaved(store.storage, key, {
        v: 1,
        preset: s.presetId,
        presets: { ...existing?.presets, [s.presetId]: s.layout },
      });
    } else {
      writeSaved(store.storage, key, { v: 1, layout: s.layout });
    }
  });
}

/**
 * Persist the workspace layout in the instance's `storage` across reloads and preset switches. Framework-free.
 * For preset-based apps, each preset remembers how the person left it and "Reset layout" restores its design.
 */
export function persistLayout(options: PersistLayoutOptions = {}): Feature {
  const key = options.key ?? "layout";
  const storages = new WeakMap<Env, StoragePort>();
  return {
    id: "persistLayout",
    services: {
      savedLayout: (env, presetId) => {
        const storage = storages.get(env);
        return storage ? readSaved(storage, key)?.presets?.[presetId] : undefined;
      },
    },
    boot(store) {
      storages.set(store.env, store.storage);
      restoreLayout(store, key);
    },
    start(store) {
      storages.set(store.env, store.storage);
      return watchLayout(store, key);
    },
  };
}
