/** The examples' ⌘K "Switch between light and dark": the other theme from the one on screen, as a Jali setting. */
import type { Command, Jali } from "jali-layout";

/** The theme Jali's setting puts on screen now: under "system", the system's. */
export function shownTheme(jali: Jali): "light" | "dark" {
  const { theme } = jali.get().settings;
  const systemDark = !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  return theme === "dark" || (theme === "system" && systemDark) ? "dark" : "light";
}

/** Changes Jali's theme setting to the one not on screen now. */
export function switchTheme(jali: Jali) {
  jali.actions.changeSettings({ theme: shownTheme(jali) === "dark" ? "light" : "dark" });
}

/** The command, under the app's own id (`markets.theme`). */
export const themeCommand = (id: string): Command => ({
  id,
  title: "Switch between light and dark",
  group: "Settings",
  run: switchTheme,
});
