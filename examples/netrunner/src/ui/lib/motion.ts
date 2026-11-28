/**
 * Motion for the app's own drawings, at CyberSpec's FX level (the timeline's canvas, the ladder's replay, the dial's
 * needle, values decoding in): they move unless it is "off" (or the system asks for reduced motion before the person
 * has chosen), when they draw one still frame. CSS follows the same level through CyberSpec's --cy-fx-* tokens.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { fxLevel, onFxChange, type FxLevel } from "#src/vendor/cyberspec/lib/fx.ts";

/** The FX level now, and on every change. */
export function useFxLevel(): FxLevel {
  return useSyncExternalStore(onFxChange, fxLevel, () => "off");
}

/** Whether anything should move. */
export function useFxMoves(): boolean {
  return useFxLevel() !== "off";
}

/**
 * Calls `frame(t, dt)` on every animation frame while `running`, with `t` in seconds since it started and `dt` the
 * seconds since the last frame (capped, so a background tab coming back doesn't jump). Paused while the tab is
 * hidden, since requestAnimationFrame is.
 */
export function useAnimationFrame(frame: (t: number, dt: number) => void, running: boolean) {
  const latest = useRef(frame);
  latest.current = frame;
  useEffect(() => {
    if (!running) return;
    let id = 0;
    let start = 0;
    let last = 0;
    const tick = (now: number) => {
      if (!start) start = last = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      latest.current((now - start) / 1000, dt);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [running]);
}

/**
 * What a letter or digit not yet decoded shows: marks no value is written in, from the Latin-1 set that every face
 * here carries (Rajdhani, Atkinson, Atkinson Mono), so the noise is drawn in the text's own face.
 */
export const NOISE = "×÷¦¤§";

/** A letter or a digit, in any script: what decodes. Punctuation and spaces hold still. */
const decodes = (c: string) => /[\p{L}\p{N}]/u.test(c);

/**
 * One frame of `text` decoding in, `progress` from 0 to 1: the part read so far, then the rest with its letters and
 * digits as noise and its punctuation in place. The shape of an address is there from the start (192.168.1.1 reads
 * ×÷¦.¤§×.÷.¦), and no frame is a different value: redrawing a digit as another digit put 192.168.1.7 on screen for
 * 192.168.1.1, a wrong answer that looks right, which in a lab is worse than noise.
 */
export function decodeFrame(text: string, progress: number, pick: () => number = Math.random) {
  const chars = [...text];
  const read = Math.max(0, Math.floor(progress * chars.length));
  return chars
    .map((c, i) => (i < read || !decodes(c) ? c : NOISE.charAt(Math.floor(pick() * NOISE.length))))
    .join("");
}

/**
 * The text, decoding in left to right over a moment while `on` (FX "full"). A new text starts as noise, never as the
 * text it replaces: until its first frame is drawn, the old one would be a wrong value under the new one's label.
 */
export function useDecoded(text: string, on: boolean): string {
  // The frame and the text it is a frame of. Nothing yet when it mounts decoding, so it mounts as noise.
  const [frame, setFrame] = useState<{ of: string | null; shown: string }>(() => ({
    of: on ? null : text,
    shown: text,
  }));
  useEffect(() => {
    if (!on || !text) return undefined;
    let raf = 0;
    const start = performance.now();
    const dur = Math.min(420, 140 + text.length * 9);
    const tick = (now: number) => {
      const p = (now - start) / dur;
      setFrame({ of: text, shown: p >= 1 ? text : decodeFrame(text, p) });
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, on]);
  if (!on) return text;
  // The same noise every render until the first frame, so rendering stays pure.
  return frame.of === text ? frame.shown : decodeFrame(text, 0, () => 0);
}
