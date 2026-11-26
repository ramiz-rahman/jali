/**
 * The centre snap, with hysteresis: pulled in within SNAP_IN px of the centre, let go beyond SNAP_OUT. A light catch,
 * not a pull: dividers often start near the centre (two panes of nearly equal weight), and a column has little room to
 * drag in, so a wide snap jumped the line on the first move and held it through a good part of the drag.
 */
export const SNAP_IN = 4;
export const SNAP_OUT = 8;

/** Return the snapped value. The caller tracks whether the returned value equals centre. */
export function snapToCentre(value: number, centre: number, wasSnapped: boolean): number {
  return Math.abs(value - centre) <= (wasSnapped ? SNAP_OUT : SNAP_IN) ? centre : value;
}
