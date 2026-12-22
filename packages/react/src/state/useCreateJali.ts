import type { AnyJali } from "@jali/core";
import { useInsertionEffect, useRef, useState } from "react";

/**
 * Create one Jali instance per component mount, safe for server rendering, React Strict Mode and `<Activity>`.
 *
 * Calls `create` once (like `useState(create)`), so server requests never share an instance, and destroys it when
 * the component really unmounts. Strict Mode's development remount keeps it, and so does hiding the component
 * (`<Activity mode="hidden">`, which Next.js puts around a route people leave): it is there when they come back.
 */
export function useCreateJali<T extends AnyJali>(create: () => T): T {
  const [jali] = useState(create);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // An insertion effect, for its cleanup: React runs the other kinds' when it hides a component too, and this one's
  // only when the component goes.
  useInsertionEffect(() => {
    clearTimeout(timer.current);
    return () => {
      // After the commit: destroying tells the instance's parts, which may not update during one. Fast Refresh runs
      // the cleanup and then the effect again, which keeps the instance.
      timer.current = setTimeout(() => jali.destroy(), 0);
    };
  }, [jali]);
  return jali;
}
