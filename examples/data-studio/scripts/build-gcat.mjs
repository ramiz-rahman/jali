#!/usr/bin/env node
/**
 * Builds Data Studio's database from GCAT, Jonathan McDowell's General Catalog of Artificial Space Objects
 * (https://planet4589.org/space/gcat, CC BY 4.0): every orbital launch attempt, every payload it carried, and the
 * rockets (GCAT's launch vehicles), sites, pads and organisations they name. Writes one tab-separated file per table, in Postgres's COPY text
 * format, to src/data/gcat/, where the app loads them (src/data/gcat.ts).
 *
 *   node examples/data-studio/scripts/build-gcat.mjs [dir]
 *
 * `dir` holds GCAT's TSV files (launch.tsv, satcat.tsv, psatcat.tsv, orgs.tsv, sites.tsv, lp.tsv, lv.tsv); without
 * it they are downloaded to node_modules/.cache/gcat. What changes from GCAT's own files is said in
 * src/data/gcat/README.md: codes become words from GCAT's documentation, dates become ISO text, and only orbital
 * launches and their payloads are kept.
 */
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../src/data/gcat");
const SOURCE = "https://planet4589.org/space/gcat/tsv";
const FILES = {
  launch: "launch/launch.tsv",
  satcat: "cat/satcat.tsv",
  psatcat: "cat/psatcat.tsv",
  orgs: "tables/orgs.tsv",
  sites: "tables/sites.tsv",
  lp: "tables/lp.tsv",
  lv: "tables/lv.tsv",
};

const dir = process.argv[2]
  ? resolve(process.argv[2])
  : resolve(here, "../../../node_modules/.cache/gcat");
mkdirSync(dir, { recursive: true });
const raw = new Map();
for (const [name, path] of Object.entries(FILES)) {
  const file = join(dir, `${name}.tsv`);
  try {
    raw.set(name, readFileSync(file, "utf8"));
    continue;
  } catch (err) {
    if (err?.code !== "ENOENT") throw err;
  }
  const res = await fetch(`${SOURCE}/${path}`);
  if (!res.ok) throw new Error(`${SOURCE}/${path}: ${res.status}`);
  const text = await res.text();
  const tmp = join(dir, `.${name}.${process.pid}.${Date.now()}.tmp`);
  try {
    writeFileSync(tmp, text, { flag: "wx" });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
  raw.set(name, text);
}

/** A GCAT file's rows, as objects by its header's names; "-" (GCAT's null) and padding are gone. */
function read(name) {
  const [head, ...lines] = raw.get(name).split("\n");
  const names = head.replace(/^#/, "").split("\t");
  return lines
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const cells = l.split("\t");
      return Object.fromEntries(
        names.map((n, i) => {
          const v = (cells[i] ?? "").trim();
          return [n, v === "-" || v === "" ? null : v];
        }),
      );
    });
}

// ---------- GCAT's codes, in words (from its documentation pages, cited per table) ----------

const MONTHS = {
  Jan: 1,
  Feb: 2,
  Mar: 3,
  Apr: 4,
  May: 5,
  Jun: 6,
  Jul: 7,
  Aug: 8,
  Sep: 9,
  Oct: 10,
  Nov: 11,
  Dec: 12,
};
/**
 * A GCAT "vague date" ("1957 Oct  4 1933", "1958 Oct", "1961?") as ISO text to the precision it has: "1957-10-04
 * 19:33", "1958-10", "1961". GCAT's "?" (uncertain) is dropped; the README says so.
 */
function isoDate(v) {
  if (!v) return null;
  const m = /^(\d{4})(?:\s+([A-Z][a-z]{2})(?:\s+(\d{1,2})(?:\s+(\d{2})(\d{2}))?)?)?/.exec(
    v.replace(/\?/g, ""),
  );
  if (!m) return null;
  const [, y, mon, d, hh, mm] = m;
  const month = mon && MONTHS[mon];
  if (!month) return y;
  const ym = `${y}-${String(month).padStart(2, "0")}`;
  if (!d) return ym;
  const ymd = `${ym}-${d.padStart(2, "0")}`;
  return hh ? `${ymd} ${hh}:${mm}` : ymd;
}
const num = (v) => {
  const n = v == null ? NaN : Number(v.replace(/[?~]/g, ""));
  return Number.isFinite(n) ? n : null;
};
const positive = (v) => {
  const n = num(v);
  return n && n > 0 ? n : null;
};
/** A code field that may name several ("ESA/AE") or be unsure ("KVR?"): the first one GCAT's table has. */
const firstOf = (v, known) =>
  v
    ?.replace(/\?/g, "")
    .split("/")
    .find((c) => known.has(c)) ?? null;

// Organisation class, and the state-like types (web/orgs/index.html).
const ORG_CLASS = {
  A: "Academic or non-profit",
  B: "Commercial",
  C: "Civil government",
  D: "Defence",
};
const STATE_TYPES = { CY: "Country", CYP: "Province", IGO: "Intergovernmental", AP: "World" };
// Launch result, the second letter of LaunchCode (web/launch/lcols.html, web/intro/success.html).
const RESULT = { S: "Success", F: "Failure", U: "Unknown", E: "Pad explosion", A: "Pad abort" };
// Payload purpose (web/cat/pcols.html, "Category").
const PURPOSE = {
  AST: "Astronomy",
  BIO: "Life sciences",
  CAL: "Calibration",
  COM: "Communications",
  EDU: "Education",
  EOSCI: "Earth science",
  EW: "Early warning",
  GEOD: "Geodesy",
  IMG: "Imaging",
  "IMG-R": "Radar imaging",
  INF: "Infrastructure",
  MET: "Weather",
  "MET-RO": "Weather (radio occultation)",
  MGRAV: "Microgravity",
  MISC: "Other",
  NAV: "Navigation",
  PLAN: "Deep space",
  RB: "Rocket body",
  RV: "Reentry vehicle",
  SCI: "Science",
  SIG: "Signals intelligence",
  SS: "Human spaceflight",
  TARG: "Target",
  TECH: "Technology",
  WEAPON: "Weapon",
};
// Orbit category, before any "/" qualifier (web/intro/orbits.html).
const ORBIT = {
  ATM: "Atmospheric",
  SO: "Suborbital",
  TA: "Trans-atmospheric",
  LLEO: "Low Earth (lower)",
  LEO: "Low Earth (upper)",
  MEO: "Medium Earth",
  HEO: "Highly elliptical",
  GTO: "Geotransfer",
  GEO: "Geosynchronous",
  VHEO: "Very high Earth",
  DSO: "Deep space",
  CLO: "Cislunar",
  EEO: "Earth escape",
  HCO: "Around the Sun",
  PCO: "Around another world",
  SSE: "Leaving the Solar System",
};
// Where an object's flight ended, by its status code (web/intro/phases.html).
const STATUS = {
  O: "In orbit",
  AO: "Attached in orbit",
  E: "Exploded",
  N: "Renamed",
  S: "Suborbital entry",
  R: "Reentered",
  D: "Deorbited",
  L: "Landed",
  AS: "Reentered attached",
  AR: "Reentered attached",
  AL: "Landed attached",
  F: "Failed",
  DSO: "Deep space",
  DK: "Docked",
  GRP: "Grappled",
  TFR: "Transferred",
  C: "Collided",
};
const words = (map, v) => (v == null ? null : (map[v] ?? null));

// ---------- the subset: orbital launch attempts, their payloads, and what they name ----------

const launchRows = read("launch").filter((r) => r.LaunchCode?.startsWith("O"));
const launchIds = new Set(launchRows.map((r) => r.Launch_Tag));
const payloadInfo = new Map(read("psatcat").map((r) => [r.JCAT, r]));
const satRows = read("satcat").filter(
  (r) => payloadInfo.has(r.JCAT) && launchIds.has(r.Launch_Tag),
);

const orgRows = new Map(read("orgs").map((r) => [r.Code, r]));
const orgCodes = new Set(orgRows.keys());
const siteRows = new Map(read("sites").map((r) => [r.Site, r]));
const padRows = new Map(read("lp").map((r) => [`${r.Site} ${r.Code}`, r]));
const lvRows = new Map(read("lv").map((r) => [`${r.LV_Name}\t${r.LV_Variant ?? "-"}`, r]));

// A rocket and variant as GCAT names them; a launch whose variant isn't listed ("?") is the rocket's base entry.
const vehicleKey = (name, variant) =>
  lvRows.has(`${name}\t${variant ?? "-"}`)
    ? `${name}\t${variant ?? "-"}`
    : lvRows.has(`${name}\t-`)
      ? `${name}\t-`
      : null;
const vehicleId = (key) => {
  const [name, variant] = key.split("\t");
  return variant === "-" ? name : `${name} ${variant}`;
};
// A launch's pad, under its site's code, or the code that site has across its renamings (UCode).
const padKey = (site, pad) => {
  if (!site || !pad) return null;
  const ucode = siteRows.get(site)?.UCode;
  return [`${site} ${pad}`, ucode && `${ucode} ${pad}`].find((k) => k && padRows.has(k)) ?? null;
};
const siteOf = (v) => (v && siteRows.has(v.replace(/\?/g, "")) ? v.replace(/\?/g, "") : null);

const launches = launchRows.map((r) => {
  const code = r.LaunchCode;
  const result = RESULT[code[1]] ?? "Unknown";
  const fraction = /\d+/.exec(code.slice(2))?.[0];
  const site = siteOf(r.Launch_Site);
  const vehicle = vehicleKey(r.LV_Type, r.Variant);
  return {
    id: r.Launch_Tag,
    launched_at: isoDate(r.Launch_Date),
    mission: r.Mission ?? r.Flight,
    rocket_id: vehicle && vehicleId(vehicle),
    site_id: site,
    pad_id: padKey(site, r.Launch_Pad),
    agency_id: firstOf(r.Agency, orgCodes),
    outcome: result,
    // GCAT's success fraction: 1 or 0, or the share it gives a partly successful launch (OS75 is 0.75).
    success: fraction
      ? Number(fraction) / 100
      : result === "Success"
        ? 1
        : result === "Failure"
          ? 0
          : null,
    payload_t: positive(r.OrbPay),
    _vehicle: vehicle,
  };
});

const satellites = satRows.map((r) => {
  const p = payloadInfo.get(r.JCAT);
  const purposes = (p.Category ?? "")
    .replace(/[?*]/g, "")
    .split("/")
    .map((c) => PURPOSE[c])
    .filter(Boolean);
  const classes = (p.Class ?? "")
    .split("")
    .map((c) => ORG_CLASS[c])
    .filter(Boolean);
  return {
    id: r.JCAT,
    name: p.Name ?? r.Name,
    launch_id: r.Launch_Tag,
    owner_id: firstOf(r.Owner, orgCodes),
    manufacturer_id: firstOf(r.Manufacturer, orgCodes),
    purpose: purposes.length ? purposes.join(", ") : null,
    sector: classes.length ? classes.join(", ") : null,
    program: p.Program,
    mass_kg: positive(r.Mass),
    orbit: words(ORBIT, r.OpOrbit?.split("/")[0]),
    perigee_km: num(r.Perigee),
    apogee_km: num(r.Apogee),
    inclination_deg: num(r.Inc),
    status: words(STATUS, r.Status?.split(" ")[0]),
    ended_on: isoDate(r.DDate),
  };
});

const vehicleKeys = new Set(launches.map((l) => l._vehicle).filter(Boolean));
const rockets = [...vehicleKeys].sort().map((key) => {
  const r = lvRows.get(key);
  return {
    id: vehicleId(key),
    name: r.LV_Name,
    variant: r.LV_Variant,
    family: r.LV_Family,
    manufacturer_id: firstOf(r.LV_Manufacturer, orgCodes),
    stages: positive(r.LV_Max_Stage),
    length_m: positive(r.Length),
    diameter_m: positive(r.Diameter),
    launch_mass_t: positive(r.Launch_Mass),
    leo_capacity_kg: positive(r.LEO_Capacity),
    gto_capacity_kg: positive(r.GTO_Capacity),
  };
});

const padIds = new Set(launches.map((l) => l.pad_id).filter(Boolean));
const pads = [...padIds].sort().map((key) => {
  const r = padRows.get(key);
  return {
    id: key,
    site_id: r.Site,
    name: r.EName ?? r.Name ?? r.Code,
    latitude: num(r.Latitude),
    longitude: num(r.Longitude),
    opened: isoDate(r.TStart),
    closed: isoDate(r.TStop),
  };
});

const siteIds = new Set(
  [...launches.map((l) => l.site_id), ...pads.map((p) => p.site_id)].filter(Boolean),
);
const sites = [...siteIds].sort().map((code) => {
  const r = siteRows.get(code);
  return {
    id: code,
    name: r.EName ?? r.Name ?? code,
    country_id: firstOf(r.StateCode, orgCodes),
    operator_id: firstOf(r.Parent, orgCodes),
    location: r.Location,
    latitude: num(r.Latitude),
    longitude: num(r.Longitude),
    opened: isoDate(r.TStart),
    closed: isoDate(r.TStop),
  };
});

// Every organisation something names, and the countries and parents they name in turn.
const named = new Set(
  [
    ...launches.map((l) => l.agency_id),
    ...satellites.flatMap((s) => [s.owner_id, s.manufacturer_id]),
    ...rockets.map((v) => v.manufacturer_id),
    ...sites.flatMap((s) => [s.country_id, s.operator_id]),
  ].filter(Boolean),
);
for (const pending = [...named]; pending.length;) {
  const r = orgRows.get(pending.pop());
  for (const next of [firstOf(r.StateCode, orgCodes), firstOf(r.Parent, orgCodes)])
    if (next && !named.has(next)) {
      named.add(next);
      pending.push(next);
    }
}
const organisations = [...named].sort().map((code) => {
  const r = orgRows.get(code);
  const stateType = (r.Type ?? "")
    .split("/")
    .map((t) => STATE_TYPES[t])
    .find(Boolean);
  const country = firstOf(r.StateCode, orgCodes);
  return {
    id: code,
    name: r.EName ?? r.Name ?? code,
    short_name: r.ShortEName ?? r.ShortName,
    kind: stateType ?? words(ORG_CLASS, r.Class),
    country_id: country === code ? null : country,
    parent_id: firstOf(r.Parent, orgCodes),
    location: r.Location,
    founded: isoDate(r.TStart),
    closed: isoDate(r.TStop),
  };
});

// ---------- written as COPY text: tab-separated, \N for null ----------

const cell = (v) =>
  v == null ? "\\N" : String(v).replace(/\\/g, "\\\\").replace(/\t/g, "\\t").replace(/\n/g, "\\n");
const tables = { organisations, sites, pads, rockets, launches, satellites };
mkdirSync(out, { recursive: true });
for (const [name, rows] of Object.entries(tables)) {
  const columns = Object.keys(rows[0]).filter((c) => !c.startsWith("_"));
  const text = rows.map((r) => columns.map((c) => cell(r[c])).join("\t")).join("\n") + "\n";
  writeFileSync(join(out, `${name}.tsv`), text);
  console.log(
    `${name}: ${rows.length} rows, ${columns.length} columns, ${(text.length / 1024).toFixed(0)} KB`,
  );
}
const updated =
  /# Updated (.*)/.exec(readFileSync(join(dir, "launch.tsv"), "utf8"))?.[1] ?? "unknown";
writeFileSync(join(out, "UPDATED"), `${updated.trim()}\n`);
console.log(`GCAT data updated ${updated}`);
