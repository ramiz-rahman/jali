import { beforeAll, describe, expect, it } from "vite-plus/test";
import { createDataLayer } from "@jali-examples/shared/data";
import { gcat } from "./gcat";

describe("GCAT, as Data Studio loads it", () => {
  const { api } = createDataLayer(gcat);
  beforeAll(() => api.ready(), 60000);

  it("has every orbital launch attempt and its payloads, every key resolving", async () => {
    const catalog = await api.catalog();
    const count = (t: string) => catalog.find((c) => c.name === t)!.rowCount;
    expect(catalog.map((t) => t.name)).toEqual(gcat.tables);
    expect(count("launches")).toBeGreaterThan(7000);
    expect(count("satellites")).toBeGreaterThan(27000);
    // The foreign keys are real constraints, added after the rows: a loaded database has no broken link.
    const launches = catalog.find((t) => t.name === "launches")!;
    expect(launches.columns.find((c) => c.name === "rocket_id")?.references).toEqual({
      table: "rockets",
      column: "id",
    });
  });

  it("reads Sputnik 1 and its launch as GCAT has them", async () => {
    const sputnik = await api.record("satellites", "S00002");
    expect(sputnik).toMatchObject({ name: "First Sputnik", launch_id: "1957 ALP" });
    const launch = await api.record("launches", "1957 ALP");
    expect(launch).toMatchObject({
      launched_at: "1957-10-04 19:28",
      outcome: "Success",
      success: 1,
    });
  });

  it("links a record both ways: its keys to records, and lists of what points at it, named in words", async () => {
    const org = await api.record("organisations", "NASA");
    const labels = (await api.related("organisations", org!)).map((r) => r.label);
    expect(labels).toEqual(expect.arrayContaining(["Satellites it owns", "Launches it ran"]));
    const satellites = (await api.catalog()).find((t) => t.name === "satellites")!;
    const linksTo = Object.fromEntries(satellites.columns.map((c) => [c.name, c.linksTo]));
    expect(linksTo).toMatchObject({
      launch_id: "launches",
      owner_id: "organisations",
      manufacturer_id: "organisations",
    });
  });
});
