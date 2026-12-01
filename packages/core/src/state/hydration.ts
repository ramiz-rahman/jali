/**
 * Hydrating a server's HTML. A server can't know what this device kept: settings, a curated page's mode and layout, pane
 * state, the sizes the person dragged, the system's dark theme, the page's direction. So while the browser hydrates,
 * the instance holds the state the server rendered (`serverState`, create-jali.ts), and every part's first render
 * agrees with the server's HTML. Once the panes have hydrated, what the device kept comes back in one change.
 *
 * A page rendered only in the browser never holds: the adapter asks only while React hydrates.
 */
import type { UiState } from "./types";

export interface Hydration {
  /** The state to render from now: the server's, the first time it is asked for and only then; else null. */
  begin(now: UiState): UiState | null;
  /** The change that brings back what the device kept, once; null when not hydrating. */
  end(now: UiState): Partial<UiState> | null;
  /** While hydrating, the state the device kept; null otherwise. */
  kept(): UiState | null;
}

export function createHydration(serverState: () => (() => UiState) | undefined): Hydration {
  let held: { server: UiState; device: UiState } | null = null;
  let tried = false;
  return {
    begin(now) {
      const server = serverState();
      if (tried || !server) return null;
      tried = true;
      held = { server: server(), device: now };
      return held.server;
    },
    end(now) {
      if (!held) return null;
      const { server, device } = held;
      held = null;
      return restored(now, server, device);
    },
    kept: () => held?.device ?? null,
  };
}

/**
 * What the device kept, over `now`. What changed while hydrating is kept: a setting the person changed, a pane's own
 * writes (over what was kept for it), and a layout moved meanwhile (then the device's layout doesn't come back, and
 * nor do its focus, page and selections, which belong to it).
 */
export function restored(now: UiState, server: UiState, device: UiState): Partial<UiState> {
  const untouched = <K extends keyof UiState>(k: K) => now[k] === server[k];
  const merged = <K extends "paneState" | "paneStateOf">(k: K): UiState[K] =>
    untouched(k) ? device[k] : { ...device[k], ...now[k] };
  const still =
    untouched("layout") && untouched("view") && untouched("page") && untouched("presetId");
  return {
    settings: untouched("settings") ? device.settings : now.settings,
    systemDark: device.systemDark,
    dir: device.dir,
    prefs: untouched("prefs") ? device.prefs : now.prefs,
    paneState: merged("paneState"),
    paneStateOf: merged("paneStateOf"),
    ...(still
      ? {
          layout: device.layout,
          view: device.view,
          page: device.page,
          presetId: device.presetId,
          selection: device.selection,
          selectionOf: device.selectionOf,
        }
      : {}),
  };
}
