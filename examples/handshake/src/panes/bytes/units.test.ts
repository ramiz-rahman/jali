/** The bytes pane's targets: units in byte order, fields that share bytes gathered, groups walked into, the strip. */
import { ready } from "#src/packets/testing.ts";
import { pathNames, segmentsOf, stepUnit, unitAt, unitsIn, unitsOf } from "./units";

describe("unitsOf", async () => {
  const c = await ready("tcp-lifecycle");
  const syn = c.packets[0]!;
  const u = unitsOf(syn);

  it("covers every header byte with a unit, in byte order", () => {
    expect(u.at.every((n) => n >= 0)).toBe(true);
    const offsets = u.list.map((x) => x.offset);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    expect(unitAt(u, 30)?.title).toBe("Destination");
    expect(unitAt(u, 30)?.length).toBe(4);
  });

  it("keeps a MAC address whole, its vendor prefix and bits inside it", () => {
    const mac = unitAt(u, 0)!;
    expect(mac.title).toBe("Destination");
    expect(mac.length).toBe(6);
    expect(u.byField.get("eth.dst.oui")).toBe(mac);
    expect(u.byField.get("eth.dst.lg")).toBe(mac);
  });

  it("gathers fields that share bytes into one unit, in the header's order", () => {
    expect(unitAt(u, 14)?.title).toBe("Version · Header length");
    const tcp = unitAt(u, 46)!;
    expect(tcp).toBe(unitAt(u, 47));
    expect(tcp.title).toBe("Header length · Flags");
    expect(tcp.length).toBe(2);
    // Lighting one flag in the dissection targets the same unit.
    const syn = tcp.fields[1]!.children!.find((f) => f.name === "SYN")!;
    expect(u.byField.get(syn.id)).toBe(tcp);
    expect(unitAt(u, 20)?.title).toBe("Flags · Fragment offset");
  });

  it("walks into a group whose parts split it: each TCP option is its own unit", () => {
    const options = u.byId.get("tcp.options")!;
    expect(u.byField.get(options.id)).toBeUndefined();
    expect(unitsIn(u, options).map((x) => x.title)).toEqual([
      "Maximum segment size",
      "SACK permitted",
      "Timestamps",
      "No-operation (NOP)",
      "Window scale",
    ]);
  });

  it("steps from unit to unit, and from nothing to the ends", () => {
    expect(stepUnit(u, undefined, 1)).toBe(u.list[0]);
    expect(stepUnit(u, undefined, -1)).toBe(u.list.at(-1));
    expect(stepUnit(u, 30, 1)?.offset).toBe(34);
    expect(stepUnit(u, 0, -1)).toBe(u.list[0]);
  });

  it("names where a field sits, below its header", () => {
    const mss = unitAt(u, 54)!;
    expect(pathNames(u, mss.fields[0]!)).toEqual(["Options"]);
    expect(pathNames(u, unitAt(u, 0)!.fields[0]!)).toEqual([]);
  });

  it("points the bytes a group's parts leave at the group", async () => {
    const get = c.packets[3]!;
    const g = unitsOf(get);
    const line = g.byId.get("http.request")!;
    const method = unitAt(g, line.offset)!;
    expect(method.title).toBe("Method");
    // The space after the method is the request line's own.
    const space = line.offset + 3;
    expect(unitAt(g, space)).toBeUndefined();
    expect(g.point[space]).toBe(line.id);
    expect(g.block[space]).not.toBe(g.block[space - 1]);
  });
});

describe("segmentsOf", () => {
  it("draws the headers in byte order, covering every byte", async () => {
    const c = await ready("tcp-lifecycle");
    const p = c.packets[0]!;
    const s = segmentsOf(p, p.data.length);
    expect(s.map((x) => x.label)).toEqual(["Ethernet", "IPv4", "TCP"]);
    expect(s.reduce((n, x) => n + x.length, 0)).toBe(p.data.length);
  });
});
