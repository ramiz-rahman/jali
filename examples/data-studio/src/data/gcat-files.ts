/**
 * The database's rows, as the build writes them (scripts/build-gcat.mjs): Postgres's COPY text, one file a table, in
 * the order they load. A chunk of its own (gcat.ts imports it when the database starts), so the app draws while the
 * rows download.
 */
import organisations from "./gcat/organisations.tsv?raw";
import sites from "./gcat/sites.tsv?raw";
import pads from "./gcat/pads.tsv?raw";
import rockets from "./gcat/rockets.tsv?raw";
import launches from "./gcat/launches.tsv?raw";
import satellites from "./gcat/satellites.tsv?raw";

export const FILES: [string, string][] = [
  ["organisations", organisations],
  ["sites", sites],
  ["pads", pads],
  ["rockets", rockets],
  ["launches", launches],
  ["satellites", satellites],
];
