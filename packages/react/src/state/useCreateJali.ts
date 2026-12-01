import type { AnyJali } from "@jali/core";
import { useEffect, useRef, useState } from "react";

/**
 * Create one Jali instance per component mount, safe for server rendering and React Strict Mode.
 *
 * Calls `create` once (like `useState(create)`), so server requests never share an instance, and destroys it when
 * the component really unmounts while surviving Strict Mode's development double-invoke.
 */
export function useCreateJali<T extends AnyJali>(create: () => T): T {
  const [jali] = useState(create);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
    return () => {
      // Defer destroy past Strict Mode's synchronous dev remount; a real unmount destroys it cleanly.
      timer.current = setTimeout(() => {
        timer.current = undefined;
        jali.destroy();
      }, 0);
    };
  }, [jali]);
  return jali;
}
