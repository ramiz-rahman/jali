/**
 * The ladder's replay: a line that runs down the log at a steady pace, or, with motion off, steps from row to row,
 * saying each row it passes. It is stopped, playing, or paused where it was.
 */
import { useRef, useState } from "react";
import { useAnimationFrame } from "#src/ui/lib/motion.ts";

/** The pace down the log, in px a second (a round trip is 80px: about a second); with motion off, a row a step. */
const PLAY_PX = 84;
const STEP_S = 0.7;

/** `y` is where the line is, `from` where it started (rows between them have been passed). */
type Replay = { status: "stopped" } | { status: "playing" | "paused"; y: number; from: number };

export function useReplay({
  ys,
  endY,
  moves,
  onPass,
  onFrame,
  onEnd,
}: {
  /** Each row's line, in px down the log. */
  ys: readonly number[];
  /** Once the line is past this, the replay is over. */
  endY: number;
  /** Motion is on: the line sweeps; off, it steps. */
  moves: boolean;
  /** The line has just passed row `i`. */
  onPass: (i: number) => void;
  /** The line is at `y` now. */
  onFrame: (y: number) => void;
  /** The line ran past the end. */
  onEnd: () => void;
}) {
  const [replay, setReplay] = useState<Replay>({ status: "stopped" });
  // Where the line is between renders, and the time since the last step with motion off.
  const line = useRef(0);
  const clock = useRef(0);

  useAnimationFrame((_t, dt) => {
    const from = line.current;
    let y = from + PLAY_PX * dt;
    if (!moves) {
      clock.current += dt;
      if (clock.current < STEP_S) return;
      clock.current = 0;
      y = ys.find((r) => r > from + 0.5) ?? endY + 1;
    }
    let passed = -1;
    ys.forEach((r, i) => {
      if (r > from && r <= y) passed = i;
    });
    line.current = y;
    setReplay((r) => (r.status === "playing" ? { ...r, y } : r));
    onFrame(y);
    if (passed >= 0) onPass(passed);
    if (y > endY) {
      setReplay({ status: "stopped" });
      onEnd();
    }
  }, replay.status === "playing");

  const play = (from: number) => {
    line.current = from;
    clock.current = STEP_S;
    setReplay({ status: "playing", y: from, from });
  };

  return {
    playing: replay.status === "playing",
    /** The line, while playing or paused. */
    y: replay.status === "stopped" ? null : replay.y,
    from: replay.status === "stopped" ? 0 : replay.from,
    play,
    /** Pause, resume where it paused, or start from `start()`. */
    toggle(start: () => number) {
      if (replay.status === "playing") setReplay({ ...replay, status: "paused" });
      else if (replay.status === "paused") {
        line.current = replay.y;
        clock.current = STEP_S;
        setReplay({ ...replay, status: "playing" });
      } else play(start());
    },
    stop: () => setReplay({ status: "stopped" }),
  };
}
