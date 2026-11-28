/**
 * What floats over the map, by its selector (map.tsx draws them; map.css places them). A frame leaves room at the
 * top and the foot for those that sit there (camera.ts), and the pins keep clear of every one (pins.ts). A new
 * overlay is one more entry here.
 */
export const FLOATING = {
  /** The days to pick from and the day's summary, on top: each of its parts is kept clear of on its own. */
  top: ".map-top",
  /** The route key, at the foot. */
  legend: ".map-legend",
  /** The selected place, at the foot. */
  card: ".map-card",
  /** The note that the tiles didn't load. */
  failed: ".map-failed",
  /** MapLibre's buttons and its attribution. */
  controls: ".maplibregl-ctrl",
} as const;

/** Every box the pins keep clear of. */
export const CLEAR_OF = [
  `${FLOATING.top} > *`,
  FLOATING.legend,
  FLOATING.card,
  FLOATING.failed,
  FLOATING.controls,
].join(", ");
