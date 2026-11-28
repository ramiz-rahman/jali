import { useMemo, useRef } from "react";
import { Guard } from "../chrome/Guard";
import { defaultIcons } from "./default";
import type { JaliIcon, JaliIcons } from "./types";

/** The same icons, name by name: an inline `icons={{ close: MyClose }}` is a new object on every render. */
const sameIcons = (a: Partial<JaliIcons> | undefined, b: Partial<JaliIcons> | undefined) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const names = Object.keys(a) as (keyof JaliIcons)[];
  return names.length === Object.keys(b).length && names.every((n) => a[n] === b[n]);
};

/** Jali's icons with the host's over them, a new object only when one of the host's changes. */
export function useIcons(icons: Partial<JaliIcons> | undefined): JaliIcons {
  const kept = useRef(icons);
  if (!sameIcons(kept.current, icons)) kept.current = icons;
  const own = kept.current;
  return useMemo(() => {
    if (!own) return defaultIcons;
    const all = { ...defaultIcons };
    // Each of the host's inside a boundary: one that throws draws Jali's own.
    for (const [name, Own] of Object.entries(own) as [keyof JaliIcons, JaliIcon][]) {
      const Fallback = defaultIcons[name];
      all[name] = (props) => (
        <Guard fallback={() => <Fallback {...props} />}>
          <Own {...props} />
        </Guard>
      );
    }
    return all;
  }, [own]);
}
