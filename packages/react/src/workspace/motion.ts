import { useEffect, useRef, useState } from "react";

const SLIDE_MS = 220;

/** True from the commit that carries a reshape until its slide has played (layout stability, state/commit/policy.ts). The class
 *  lands in the same commit as the new rects, so panes slide from where they were. */
export function useReshapeMotion(reshapes: number): boolean {
  const seen = useRef(reshapes);
  // When the slide of the last reshape ends.
  const ends = useRef(0);
  const [playing, setPlaying] = useState(false);
  const fresh = reshapes !== seen.current;
  // Keyed on the reshape alone: the render after it (no longer fresh) must not clear the timer that ends it. Its
  // cleanup ends the slide, and running again (a hidden <Activity> shown) plays only what is left of it: a cleanup
  // without a timer to end it would leave the dividers hidden.
  useEffect(() => {
    if (reshapes !== seen.current) {
      seen.current = reshapes;
      ends.current = Date.now() + SLIDE_MS;
    }
    const left = ends.current - Date.now();
    if (left <= 0) return;
    setPlaying(true);
    const t = setTimeout(() => setPlaying(false), left);
    return () => {
      clearTimeout(t);
      setPlaying(false);
    };
  }, [reshapes]);
  return fresh || playing;
}
