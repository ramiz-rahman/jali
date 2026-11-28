/**
 * Data Studio's database: every orbital launch attempt since 1957, the payloads they carried, and the rockets, sites,
 * pads and organisations they name. From GCAT, Jonathan McDowell's General Catalog of Artificial Space Objects
 * (https://planet4589.org/space/gcat), under CC BY 4.0; what was changed is in gcat/README.md, and
 * scripts/build-gcat.mjs makes the files from GCAT's own.
 */
import type { Dataset } from "@jali-examples/shared/data/types";

/** The credit the data asks for, shown in the app and its README. */
export const GCAT_CREDIT = {
  short: "GCAT",
  long: "Data from GCAT (J. McDowell, planet4589.org/space/gcat), CC BY 4.0",
  href: "https://planet4589.org/space/gcat",
} as const;

// The tables, columns in the order a grid shows them. Keys are GCAT's own codes: a launch's COSPAR designation
// ("1957 ALP"), a payload's JCAT ("S00002"), an organisation's code ("NASA").
const TABLES = `
CREATE TABLE organisations (
  id text PRIMARY KEY, name text NOT NULL, short_name text, kind text, country_id text, parent_id text,
  location text, founded text, closed text);
CREATE TABLE sites (
  id text PRIMARY KEY, name text NOT NULL, country_id text, operator_id text, location text,
  latitude double precision, longitude double precision, opened text, closed text);
CREATE TABLE pads (
  id text PRIMARY KEY, site_id text NOT NULL, name text NOT NULL,
  latitude double precision, longitude double precision, opened text, closed text);
CREATE TABLE rockets (
  id text PRIMARY KEY, name text NOT NULL, variant text, family text, manufacturer_id text, stages integer,
  length_m real, diameter_m real, launch_mass_t real, leo_capacity_kg integer, gto_capacity_kg integer);
CREATE TABLE launches (
  id text PRIMARY KEY, launched_at text NOT NULL, mission text, rocket_id text, site_id text, pad_id text,
  agency_id text, outcome text NOT NULL, success real, payload_t real);
CREATE TABLE satellites (
  id text PRIMARY KEY, name text NOT NULL, launch_id text NOT NULL, owner_id text, manufacturer_id text,
  purpose text, sector text, program text, mass_kg real, orbit text, perigee_km real, apogee_km real,
  inclination_deg real, status text, ended_on text);`;

// Added once the rows are in, so a table may name rows of its own that come later in its file.
const KEYS = `
ALTER TABLE organisations ADD FOREIGN KEY (country_id) REFERENCES organisations(id),
  ADD FOREIGN KEY (parent_id) REFERENCES organisations(id);
ALTER TABLE sites ADD FOREIGN KEY (country_id) REFERENCES organisations(id),
  ADD FOREIGN KEY (operator_id) REFERENCES organisations(id);
ALTER TABLE pads ADD FOREIGN KEY (site_id) REFERENCES sites(id);
ALTER TABLE rockets ADD FOREIGN KEY (manufacturer_id) REFERENCES organisations(id);
ALTER TABLE launches ADD FOREIGN KEY (rocket_id) REFERENCES rockets(id),
  ADD FOREIGN KEY (site_id) REFERENCES sites(id), ADD FOREIGN KEY (pad_id) REFERENCES pads(id),
  ADD FOREIGN KEY (agency_id) REFERENCES organisations(id);
ALTER TABLE satellites ADD FOREIGN KEY (launch_id) REFERENCES launches(id),
  ADD FOREIGN KEY (owner_id) REFERENCES organisations(id),
  ADD FOREIGN KEY (manufacturer_id) REFERENCES organisations(id);
-- The two links read on every step down the launch chain: a launch's satellites, a rocket's launches. Each record
-- counts its related rows, and without these a count scans the table (3 to 4 ms; 0.2 with them).
CREATE INDEX ON satellites (launch_id);
CREATE INDEX ON launches (rocket_id);`;
/** What a record calls the rows that point at it, by the table and key column they point from. */
const RELATED: Record<string, string> = {
  "satellites.launch_id": "Satellites it carried",
  "satellites.owner_id": "Satellites it owns",
  "satellites.manufacturer_id": "Satellites it built",
  "launches.rocket_id": "Launches of this rocket",
  "launches.site_id": "Launches from this site",
  "launches.pad_id": "Launches from this pad",
  "launches.agency_id": "Launches it ran",
  "rockets.manufacturer_id": "Rockets it built",
  "pads.site_id": "Pads at this site",
  "sites.country_id": "Launch sites here",
  "sites.operator_id": "Launch sites it runs",
  "organisations.country_id": "Organisations based here",
  "organisations.parent_id": "Organisations within it",
};

export const gcat: Dataset = {
  tables: ["launches", "satellites", "rockets", "organisations", "sites", "pads"],
  async load(db) {
    const [{ FILES }] = await Promise.all([import("./gcat-files"), db.exec(TABLES)]);
    // Postgres's COPY text format, as the build writes it: tab-separated, \N for null.
    for (const [table, text] of FILES)
      await db.query(`COPY ${table} FROM '/dev/blob'`, [], { blob: new Blob([text]) });
    await db.exec(KEYS);
  },
  // A launch is known by its mission ("Sputnik 1"); everything else has a name.
  name: (table, row) => (table === "launches" ? row.mission : row.name),
  related: (table, column) => RELATED[`${table}.${column}`],
};
