"use client";
// app/notes/use-next-location.ts
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { routerLocation } from "jali-layout/url";

/** The address as Next.js has it, for `urlSync({ location })`: a link changes the layout, and the layout the address. */
export function useNextLocation() {
  const params = useSearchParams();
  const search = params.size ? `?${params}` : "";
  const [{ address, location }] = useState(() => {
    const address = { search, changed: () => {} };
    const location = routerLocation({
      search: () => address.search,
      navigate(next, replace) {
        address.search = next;
        // Next.js follows the browser's own history calls, and makes no request for them.
        const url = window.location.pathname + next + window.location.hash;
        if (replace) window.history.replaceState(null, "", url);
        else window.history.pushState(null, "", url);
      },
      listen(changed) {
        address.changed = changed;
        return () => void (address.changed = () => {});
      },
    });
    return { address, location };
  });
  useEffect(() => {
    address.search = search;
    address.changed();
  }, [address, search]);
  return location;
}
