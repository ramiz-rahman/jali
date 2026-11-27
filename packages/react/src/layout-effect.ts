import { useEffect, useLayoutEffect } from "react";

/**
 * `useLayoutEffect` in a browser, and `useEffect` on a server, where neither runs. React 18 warns of every
 * `useLayoutEffect` a server render meets; 19 doesn't, but Jali supports both. Every layout effect in Jali uses this.
 */
export const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
