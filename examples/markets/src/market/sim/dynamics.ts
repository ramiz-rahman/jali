/**
 * How each simulated class moves. A level is a price, except a bond's, which is its yield in %: a price moves by
 * multiplying (log returns), a yield by adding.
 */
import { isBond } from "../classes";
import type { Member } from "./instruments";

/** How a level moves. */
export interface Scale {
  /** `level` moved by `move`. */
  apply(level: number, move: number): number;
  /** `level` before `move`: a close walked back a day. */
  undo(level: number, move: number): number;
  /** The move from `from` to `to`. */
  diff(to: number, from: number): number;
}

const LOG: Scale = {
  apply: (level, move) => level * Math.exp(move),
  undo: (level, move) => level / Math.exp(move),
  diff: (to, from) => Math.log(to / from),
};
const ADD: Scale = {
  apply: (level, move) => level + move,
  undo: (level, move) => level - move,
  diff: (to, from) => to - from,
};

export const scaleOf = (inst: Member): Scale => (isBond(inst) ? ADD : LOG);
