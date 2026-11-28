/** The features an engine test's instance has: Jali's defaults' engine halves (no adapter's parts), with or without the
 *  address. */
import {
  chooserFeature,
  paletteFeature,
  settingsFeature,
  urlSync,
  type Feature,
} from "@jali/core/adapter";

export { urlSync };

/** What `defaultFeatures()` turns on, as the engine sees it: the address, ⌘K, Settings and the chooser. */
export const defaultFeatures = (): Feature[] => [
  urlSync(),
  paletteFeature(),
  settingsFeature(),
  chooserFeature(),
];

/** Jali's defaults without the address. */
export const noUrl = () => defaultFeatures().filter((f) => f.id !== "urlSync");
