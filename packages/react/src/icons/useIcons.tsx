import { useMemo } from "react";
import { shallow, useKept } from "../state/select";
import { Guard } from "../ui/Guard";
import { defaultIcons } from "./default";
import type { JaliIcon, JaliIcons } from "./types";

/** Jali's icons with the host's over them, a new object only when one of the host's changes. */
export function useIcons(icons: Partial<JaliIcons> | undefined): JaliIcons {
  const own = useKept(icons, shallow);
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
