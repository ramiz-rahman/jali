/** How the decoder shows bytes being read: addresses in decimal, text as letters, numbers, and bits row by row. */
import { ready } from "#src/packets/testing.ts";
import { valueParts } from "#src/packets/fields.ts";
import { decode, isText } from "./decode";
import { unitAt, unitsOf } from "./units";
import { outline } from "./matrix";

describe("decode", async () => {
  const c = await ready("tcp-lifecycle");
  const p = c.packets[3]!;
  const u = unitsOf(p);
  const at = (i: number) => {
    const unit = unitAt(u, i)!;
    const { main } = valueParts(unit.fields[0]!.value);
    return decode(
      unit.fields,
      p.data.subarray(unit.offset, unit.offset + unit.length),
      unit.offset,
      main,
    );
  };

  it("reads an IPv4 address a byte at a time, in decimal", () => {
    expect(at(30).reading).toBe("decimal");
    expect(at(30).number).toBeUndefined();
  });

  it("reads text as letters", () => {
    expect(at(66).reading).toBe("char");
    expect(isText(Uint8Array.from([0x47, 0x45, 0x54]))).toBe(true);
    expect(isText(Uint8Array.from([0x47, 0x00, 0x54]))).toBe(false);
  });

  it("gives the number the bytes make when the value shown is something else", () => {
    // The window: 08 04 is 2052, shown scaled.
    expect(at(48).number).toBe("2052");
    // A port is the number already.
    expect(at(36).number).toBeUndefined();
  });

  it("draws packed bits a row a field, as Wireshark does", () => {
    const rows = at(46).bits!.rows;
    expect(rows.map((r) => r.field.name)).toEqual([
      "Header length",
      "Flags",
      "CWR",
      "ECE",
      "URG",
      "ACK",
      "PSH",
      "RST",
      "SYN",
      "FIN",
    ]);
    expect(rows[0]!.pattern).toBe("1000 .... .... ....");
    expect(rows.find((r) => r.field.name === "ACK")).toMatchObject({
      pattern: ".... .... ...1 ....",
      set: true,
      depth: 1,
    });
    expect(at(14).bits!.rows.map((r) => r.pattern)).toEqual(["0100 ....", ".... 0101"]);
  });

  it("brackets a MAC address's vendor prefix, and reads its two bits", () => {
    const d = at(0);
    expect(d.spans.map((s) => [s.field.name, s.from, s.to])).toEqual([["OUI", 0, 3]]);
    expect(d.bits?.rows.map((r) => r.field.name)).toEqual(["I/G bit", "U/L bit"]);
  });
});

describe("outline", () => {
  it("draws a field that wraps a row as one shape when its rows overlap, two when they don't", () => {
    const row = (l: number, r: number, t: number) => ({ l, r, t, b: t + 10 });
    expect(outline([row(50, 100, 0), row(0, 100, 10), row(0, 30, 20)]).match(/M/g)).toHaveLength(1);
    expect(outline([row(80, 100, 0), row(0, 20, 10)]).match(/M/g)).toHaveLength(2);
  });
});
