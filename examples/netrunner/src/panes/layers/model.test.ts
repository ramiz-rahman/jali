/** The layers stack: rows, the letter and who reads each row, on the bundled captures' packets. */
import { byteIndex, stackOf } from "#src/packets/fields.ts";
import { ready } from "#src/packets/testing.ts";
import type { Packet } from "#src/packets/types.ts";
import { isPrivateV4 } from "#src/packets/dissect/ip.ts";
import { stackModel } from "./model";
import { readerOf } from "./roles";

const modelOf = (p: Packet) => stackModel(stackOf(p), p.data.length, byteIndex(p).layer);
const rowNames = (m: ReturnType<typeof modelOf>) =>
  m.rows.map((r) => r.map((n) => n.name).join("+"));
const laneNames = (m: ReturnType<typeof modelOf>) =>
  m.lanes.map((r) => r.map((n) => n.name).join("+"));

describe("stackModel", () => {
  it("stacks plain HTTP one header per row, the letter on top", async () => {
    const p = (await ready("tcp-lifecycle")).packets[3]!;
    const m = modelOf(p);
    expect(rowNames(m)).toEqual(["Ethernet", "IPv4", "TCP", "HTTP"]);
    expect(m).toMatchObject({
      headers: 66,
      letter: 104,
      pad: 0,
      letterName: "HTTP",
      sealed: false,
    });
    expect(m.cuts).toEqual([0, 14, 34, 66, 170]);
    // Each row carries the rows above it: IPv4's payload starts where its header ends and runs to the end.
    const ip = m.rows[1]![0]!;
    expect(ip.spans).toEqual([
      { from: 14, to: 34, kind: "head" },
      { from: 34, to: 170, kind: "inside" },
    ]);
    expect(ip.inside).toBe(136);
  });

  it("shows a SYN as all envelope", async () => {
    const m = modelOf((await ready("tcp-lifecycle")).packets[0]!);
    expect(rowNames(m)).toEqual(["Ethernet", "IPv4", "TCP"]);
    expect(m.letter).toBe(0);
    expect(m.rows[2]![0]!.inside).toBe(0);
  });

  it("puts a TLS record's sealed bytes on a row of their own, over its 5-byte header", async () => {
    const c = await ready("tls13");
    const m = modelOf(c.packets.find((p) => p.info === "Application Data")!);
    expect(rowNames(m)).toEqual(["Ethernet", "IPv4", "TCP", "TLS", "Sealed"]);
    expect(m.rows[3]![0]).toMatchObject({ head: 5, inside: 1443 });
    expect(m.sealed).toBe(true);
  });

  it("draws a record continued from an earlier packet as sealed from its first byte", async () => {
    const c = await ready("tls13");
    const m = modelOf(c.packets.find((p) => p.info.startsWith("Application Data (continued)"))!);
    expect(m.rows[3]![0]).toMatchObject({ name: "TLS", kind: "sealed" });
    expect(m.rows).toHaveLength(4);
  });

  it("gives a QUIC short header's payload a sealed row, and coalesced packets share a row", async () => {
    const c = await ready("quic-h3");
    const short = modelOf(c.packets.find((p) => p.info.startsWith("Protected Payload"))!);
    expect(rowNames(short)).toEqual(["Ethernet", "IPv4", "UDP", "QUIC", "Sealed"]);
    expect(short.rows[3]![0]!.osi).toEqual([4, 6]);
    // A decrypted Initial's frames are the letter (the ClientHello), not QUIC's header.
    const initial = modelOf(c.packets[0]!);
    expect(initial.letter).toBeGreaterThan(200);
    const coalesced = modelOf(c.packets[1]!);
    expect(coalesced.rows[3]!.map((n) => n.name)).toEqual(["QUIC", "QUIC"]);
  });

  it("marks Ethernet's filler as padding on the frame's row, not as data", async () => {
    const c = await ready("home-lan");
    const arp = c.packets.find((p) => p.protocol === "ARP")!;
    const m = modelOf(arp);
    expect(rowNames(m)).toEqual(["Ethernet", "ARP"]);
    expect(m.pad).toBe(arp.data.length - 42);
    expect(m.rows[0]![0]!.spans.at(-1)?.kind).toBe("pad");
    expect(m.letter).toBe(0);
  });
});

describe("lanes", () => {
  it("slots the layers plain HTTP leaves empty in where they belong, over the signal", async () => {
    const m = modelOf((await ready("tcp-lifecycle")).packets[3]!);
    expect(laneNames(m)).toEqual([
      "Physical",
      "Ethernet",
      "IPv4",
      "TCP",
      "Session",
      "Presentation",
      "HTTP",
    ]);
    expect(m.lanes[0]![0]).toMatchObject({ kind: "signal", head: 170 });
    expect(m.lanes[0]![0]!.ghost?.note?.text).toMatch(/8 B preamble/);
    expect(m.lanes[5]![0]!.ghost?.job).toMatch(/HTTP goes as it was written/);
  });

  it("covers 5 and 6 with TLS, so only the signal is added", async () => {
    const c = await ready("tls13");
    const m = modelOf(c.packets.find((p) => p.info === "Application Data")!);
    expect(laneNames(m)).toEqual(["Physical", "Ethernet", "IPv4", "TCP", "TLS", "Sealed"]);
  });

  it("tops a SYN with the three layers it leaves empty", async () => {
    const m = modelOf((await ready("tcp-lifecycle")).packets[0]!);
    expect(laneNames(m).slice(-3)).toEqual(["Session", "Presentation", "Application"]);
    expect(m.lanes.at(-1)![0]!.ghost?.job).toMatch(/only TCP's own header/);
  });

  it("gives ARP every lane above it, and no port", async () => {
    const c = await ready("home-lan");
    const m = modelOf(c.packets.find((p) => p.protocol === "ARP")!);
    expect(laneNames(m)).toEqual([
      "Physical",
      "Ethernet",
      "ARP",
      "Transport",
      "Session",
      "Presentation",
      "Application",
    ]);
    expect(m.lanes[3]![0]!.ghost?.job).toMatch(/ARP is answered by the operating system/);
  });
});

describe("readerOf", () => {
  it("names the host and port a transport hands the letter to, and NAT on the way out", async () => {
    const p = (await ready("tcp-lifecycle")).packets[3]!;
    const stack = stackOf(p);
    const m = modelOf(p);
    expect(readerOf(m.rows[2]![0]!, stack)).toMatch(/at 198\.51\.100\.10.*port 80\./);
    expect(readerOf(m.rows[1]![0]!, stack)).toMatch(/\(NAT\)/);
    expect(readerOf(m.rows[3]![0]!, stack)).toBe("The program listening on port 80.");
  });

  it("knows private addresses", () => {
    expect(["10.1.2.3", "192.168.1.23", "172.20.0.1", "100.64.0.1"].every(isPrivateV4)).toBe(true);
    expect(["198.51.100.10", "172.32.0.1", "8.8.8.8"].some(isPrivateV4)).toBe(false);
  });
});
