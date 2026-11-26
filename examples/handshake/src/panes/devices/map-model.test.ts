/** The subnet map's model: where entries sit, what kind each is, how a MAC reads, and how the keys step. */
import { describe, expect, it } from "vitest";
import { analyseDevices } from "#src/scans/devices-analysis.ts";
import { parseArp } from "#src/scans/devices.ts";
import { SAMPLE_DEVICES } from "#src/scans/samples.ts";
import {
  emptyGloss,
  entryTitle,
  macParts,
  stepEntry,
  stepRow,
  subnetMap,
  subnetOf,
} from "./map-model";

const rows = () => {
  const r = parseArp(SAMPLE_DEVICES);
  if (!r.ok) throw new Error(r.error);
  return analyseDevices(r.scan.devices);
};

describe("subnetMap", () => {
  it("puts each entry in the subnet at its last octet, and the rest in the lane", () => {
    const map = subnetMap(rows());
    expect(map.prefix).toBe("192.168.1");
    expect(map.cells[1]?.kind).toBe("router");
    expect(map.cells[20]?.row.host).toBe("macbook.lan");
    expect(map.cells[12]?.kind).toBe("private");
    expect(map.cells[77]?.kind).toBe("silent");
    expect(map.cells[255]?.kind).toBe("group");
    expect(map.cells[2]).toBeUndefined();
    expect(map.outside.map((e) => e.row.ip)).toEqual(["224.0.0.251", "239.255.255.250"]);
    expect(map.order).toHaveLength(rows().length);
  });

  it("steps through the map by address, then the lane", () => {
    const { order } = subnetMap(rows());
    expect(order.map((e) => e.row.ip).slice(0, 3)).toEqual([
      "192.168.1.1",
      "192.168.1.12",
      "192.168.1.14",
    ]);
    expect(order.at(-1)?.row.ip).toBe("239.255.255.250");
  });

  it("takes the subnet most hosts share when there is no router", () => {
    const r = rows().filter((x) => x.ip !== "192.168.1.1");
    expect(subnetOf(r)).toBe("192.168.1");
    expect(subnetMap([]).prefix).toBeUndefined();
  });

  it("keeps a second entry for one address in the lane", () => {
    const r = rows();
    const twin = { ...r[3]!, id: "twin", mac: "02:00:00:00:00:01" };
    const map = subnetMap([...r, twin]);
    expect(map.outside.some((e) => e.row.id === "twin")).toBe(true);
  });
});

describe("stepping", () => {
  it("wraps round, and starts at the ends with nothing chosen", () => {
    const { order } = subnetMap(rows());
    expect(stepEntry(order, undefined, 1)?.row.ip).toBe("192.168.1.1");
    expect(stepEntry(order, undefined, -1)?.row.ip).toBe("239.255.255.250");
    expect(stepEntry(order, order.at(-1)?.row.id, 1)?.row.ip).toBe("192.168.1.1");
  });

  it("goes a row down to the nearest entry by column, and from the last row to the lane", () => {
    const { order } = subnetMap(rows());
    const id = (ip: string) => order.find((e) => e.row.ip === ip)?.row.id;
    // 32 a row: .1 is row 0; row 1 (.32–.63) holds .40, .51, .52, .60; .40 is nearest .1's column.
    expect(stepRow(order, id("192.168.1.1"), 1, 32)?.row.ip).toBe("192.168.1.40");
    expect(stepRow(order, id("192.168.1.40"), -1, 32)?.row.ip).toBe("192.168.1.12");
    expect(stepRow(order, id("192.168.1.255"), 1, 32)?.row.ip).toBe("224.0.0.251");
    expect(stepRow(order, id("224.0.0.251"), -1, 32)?.row.ip).toBe("192.168.1.255");
  });
});

describe("macParts", () => {
  it("reads the two flag bits of the first byte", () => {
    expect(macParts("00:03:93:2a:b1:7c")).toMatchObject({ local: false, group: false });
    expect(macParts("a6:83:e7:12:9c:44")).toMatchObject({
      local: true,
      group: false,
      bits: "10100110",
    });
    expect(macParts("01:00:5e:00:00:fb")).toMatchObject({ local: false, group: true });
    expect(macParts("ff:ff:ff:ff:ff:ff")).toMatchObject({ local: true, group: true });
    expect(macParts(undefined)).toBeUndefined();
    expect(macParts("0:a:eb")).toBeUndefined();
  });
});

describe("titles", () => {
  it("names an entry by its name, its group or its kind", () => {
    const map = subnetMap(rows());
    expect(entryTitle(map.cells[1]!)).toBe("router.lan");
    expect(entryTitle(map.cells[23]!)).toBe("Samsung");
    expect(entryTitle(map.cells[255]!)).toBe("Broadcast");
    expect(entryTitle(map.outside[0]!)).toBe("mDNS");
    expect(emptyGloss(0).title).toBe("Network address");
    expect(emptyGloss(9).title).toBe("Dark address");
  });
});
