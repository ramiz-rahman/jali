import type { StoragePort } from "../ports";
import { listen } from "../dom/listen";
/** Settings: defaults, persistence, and the theme (one mechanism: `data-theme` on <html> is always the resolved theme). */

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export interface Settings {
  centreDrop: "swap" | "tab";
  paneCap: number;
  theme: ThemeChoice;
  /** How a curated page marks the panes opened while investigating. */
  boundary: "tint" | "none";
}

const DEFAULT_SETTINGS: Settings = {
  centreDrop: "swap",
  paneCap: 8,
  theme: "system",
  boundary: "tint",
};
const KEY = "settings";

/** The most panes on screen a person can ask for. The settings dialog offers 2 to 16; an app's default or a saved
 *  value may go to this. */
const PANE_CAP_MAX = 64;
/** The pane caps the settings panel offers: the engine takes 1 to `PANE_CAP_MAX` from an app, a person picks from
 *  these. */
export const PANE_CAP_UI = { min: 2, max: 16 } as const;

/** What each setting may hold. Anything else, from storage or a call, is not used. */
const isOne =
  (...allowed: unknown[]) =>
  (v: unknown) =>
    allowed.includes(v);
const CHECKS: { [K in keyof Settings]: (v: unknown) => boolean } = {
  centreDrop: isOne("swap", "tab"),
  paneCap: (v) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= PANE_CAP_MAX,
  theme: isOne("system", "light", "dark"),
  boundary: isOne("tint", "none"),
};
const KEYS = /* @__PURE__ */ Object.keys(CHECKS) as (keyof Settings)[];

const EXPECTED: { [K in keyof Settings]: string } = {
  centreDrop: '"swap" or "tab"',
  paneCap: `a whole number from 1 to ${PANE_CAP_MAX}`,
  theme: '"system", "light" or "dark"',
  boundary: '"tint" or "none"',
};

const showValue = (v: unknown) =>
  typeof v === "string"
    ? JSON.stringify(v)
    : v !== null && typeof v === "object"
      ? "[object]"
      : String(v);

/** Invalid fields in the app's `createJali({ settings })` defaults (development only; production drops the caller). */
export function invalidSettings(defaults: Partial<Settings> | undefined): string[] {
  if (!defaults || typeof defaults !== "object" || Array.isArray(defaults)) return [];
  const bad: string[] = [];
  for (const k of KEYS) {
    if (!Object.hasOwn(defaults, k)) continue;
    const v = (defaults as Record<string, unknown>)[k];
    if (v === undefined || CHECKS[k](v)) continue;
    bad.push(
      `settings.${k} is ${EXPECTED[k]}, not ${showValue(v)}; using ${JSON.stringify(DEFAULT_SETTINGS[k])}`,
    );
  }
  return bad;
}

/** Apply `value` over `base`, key by key. In `strict` mode any invalid field rejects the whole patch. */
function applySettings(base: Settings, value: unknown, strict: false): Settings;
function applySettings(base: Settings, value: unknown, strict: true): Settings | undefined;
function applySettings(base: Settings, value: unknown, strict: boolean): Settings | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return strict ? undefined : { ...base };
  const out = { ...base };
  for (const k of KEYS) {
    if (!Object.hasOwn(value, k)) continue;
    const v = (value as Record<string, unknown>)[k];
    if (CHECKS[k](v)) (out as Record<string, unknown>)[k] = v;
    else if (strict) return undefined;
  }
  return out;
}

/**
 * Saved settings over the defaults (Jali's, with the app's `defaults` over them: `createJali({ settings })`). Each
 * field is checked on its own: a saved value the setting can't take (`paneCap: "8"`, `0`, `1e9`) falls back to the
 * default for that field alone, and the others are kept. Keys that aren't settings (the divider adapter and the
 * example apps' showStats from older builds) are dropped.
 */
export function loadSettings(storage: StoragePort, defaults: Partial<Settings> = {}): Settings {
  const base = applySettings(DEFAULT_SETTINGS, defaults, false);
  try {
    return applySettings(base, JSON.parse(storage.get(KEY) ?? "{}"), false);
  } catch {
    return base;
  }
}

/** `settings` with `patch` over them, or undefined when `patch` holds a value its setting can't take. Keys that aren't
 *  settings are left out. */
export const settingsWith = (settings: Settings, patch: Partial<Settings>): Settings | undefined =>
  applySettings(settings, patch, true);

export function saveSettings(storage: StoragePort, s: Settings) {
  storage.set(KEY, JSON.stringify(s));
}

export const resolveTheme = (choice: ThemeChoice, systemDark: boolean): Theme =>
  choice === "system" ? (systemDark ? "dark" : "light") : choice;

export function applyTheme(theme: Theme) {
  if (typeof document !== "undefined") document.documentElement.setAttribute("data-theme", theme);
}

const darkQuery = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;
export const systemPrefersDark = () => !!darkQuery()?.matches;

/** Calls back with the system preference whenever it changes. */
export function watchSystemTheme(cb: (dark: boolean) => void): () => void {
  const q = darkQuery();
  return q ? listen(q, "change", () => cb(q.matches)) : () => {};
}
