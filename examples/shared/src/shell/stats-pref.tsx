/**
 * The apps' own setting: show fetch and cache stats in the status line. Off unless chosen: they are for someone
 * looking at how the data layer behaves, not for using the app. Kept on this device, apart from Jali's.
 */
import { createKeptStore, useStore } from "../store";

/** Kept as `true` or `false`; a value from before versions were kept (the text "true") reads as what it says. */
export const showStats = createKeptStore<boolean>({
  key: "jali-examples:show-stats",
  version: 1,
  fallback: false,
  parse: (v) => (typeof v === "boolean" ? v : undefined),
});

export const useShowStats = () => useStore(showStats, (on) => on);

/** The fieldset the apps add to Jali's settings panel. */
export function StatsSetting() {
  const on = useShowStats();
  return (
    <fieldset>
      <legend>Status line</legend>
      <label className="jali-setting">
        <input type="checkbox" checked={on} onChange={(e) => showStats.set(e.target.checked)} />
        <span>Show fetch stats</span>
      </label>
    </fieldset>
  );
}
