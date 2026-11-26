/**
 * The apps' own setting: show fetch and cache stats in the status line. Off unless chosen: they are for someone
 * looking at how the data layer behaves, not for using the app. Kept on this device, apart from Jali's.
 */
import { useSyncExternalStore } from "react";

const KEY = "jali-examples:show-stats";
const subs = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY) === "true";
  } catch {
    return false;
  }
};
const write = (on: boolean) => {
  try {
    localStorage.setItem(KEY, String(on));
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  subs.forEach((fn) => fn());
};

export const useShowStats = () =>
  useSyncExternalStore(
    (fn) => (subs.add(fn), () => subs.delete(fn)),
    read,
    () => false,
  );

/** The fieldset the apps add to Jali's settings panel. */
export function StatsSetting() {
  const on = useShowStats();
  return (
    <fieldset>
      <legend>Status line</legend>
      <label className="jali-setting">
        <input type="checkbox" checked={on} onChange={(e) => write(e.target.checked)} />
        <span>Show fetch stats</span>
      </label>
    </fieldset>
  );
}
