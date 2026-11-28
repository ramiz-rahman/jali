/**
 * How a field's bytes become its value, for the bytes pane's readout to show the working: an IPv4 address is its
 * four bytes in decimal, a port is two bytes read as one number, a host name is its bytes as letters, and bits
 * packed into a byte are read as Wireshark draws them, one row a field: `0100 .... = Version`.
 */
import type { Field } from "#src/packets/types.ts";

export type Reading = "decimal" | "char" | "none";

export interface BitRow {
  field: Field;
  /** How far under the unit's own fields it sits, for indenting. */
  depth: number;
  /** The bits as Wireshark draws them: this field's bits, dots for the rest, a space every four. */
  pattern: string;
  /** A one-bit field that is 1. */
  set: boolean;
}

export interface Decoding {
  /** What to write under each byte: its decimal (an address), its letter (text), or nothing. */
  reading: Reading;
  /** The bytes read as one number, when that is what the field is and it isn't already its value. */
  number?: string;
  /** Packed bits, a row a field, over the bytes that hold them. */
  bits?: { offset: number; length: number; rows: BitRow[] };
  /** Parts over some of the bytes and not bits: a MAC address's vendor prefix. */
  spans: { field: Field; from: number; to: number }[];
}

const DOTTED = /^\d{1,3}(\.\d{1,3}){3}$/;
const NUMBER = /^\d[\d,]*$/;
const end = (f: Field) => f.offset + f.length;

/** Bytes that read as text: printable ASCII, tabs and line ends, and enough of them to be words. */
export function isText(b: Uint8Array): boolean {
  if (b.length < 3) return false;
  let ok = 0;
  for (const x of b) if ((x >= 0x20 && x < 0x7f) || x === 9 || x === 10 || x === 13) ok++;
  return ok === b.length;
}

/** A byte as a person reads it in text: the letter, or a name for a control character. */
export function charOf(x: number): string {
  if (x === 13) return "CR";
  if (x === 10) return "LF";
  if (x === 9) return "TAB";
  if (x === 32) return "␠";
  return x >= 0x21 && x < 0x7f ? String.fromCharCode(x) : "·";
}

/** The bytes, big-endian, as one number. */
export function bigOf(b: Uint8Array): bigint {
  let v = 0n;
  for (const x of b) v = (v << 8n) | BigInt(x);
  return v;
}

/**
 * How to show `fields`' bytes (`bytes`, from `offset`) being read. `main` is the value as the dissector reads it,
 * without its gloss.
 */
export function decode(fields: Field[], bytes: Uint8Array, offset: number, main: string): Decoding {
  const out: Decoding = { reading: "none", spans: [] };
  const all: { f: Field; depth: number }[] = [];
  const walk = (f: Field, depth: number) => {
    all.push({ f, depth });
    for (const c of f.children ?? []) if (c.length > 0) walk(c, depth + 1);
  };
  fields.forEach((f) => walk(f, 0));

  // Bits: over the bytes that hold every field drawn as bits.
  const packed = all.filter(({ f }) => f.bits !== undefined);
  if (packed.length) {
    const from = Math.min(...packed.map(({ f }) => f.offset));
    const to = Math.max(...packed.map(({ f }) => end(f)));
    const word = bigOf(bytes.subarray(from - offset, to - offset));
    const width = (to - from) * 8;
    const rows: BitRow[] = [];
    for (const { f, depth } of all) {
      // A field drawn as bits, or a whole field among them (IPv4's differentiated services byte, over its two).
      if (f.offset < from || end(f) > to) continue;
      if (f.bits === undefined && !f.children?.some((c) => c.bits !== undefined)) continue;
      const own = f.bits !== undefined ? BigInt(f.bits) : (1n << BigInt(f.length * 8)) - 1n;
      const mask = own << BigInt((to - end(f)) * 8);
      let pattern = "";
      let ones = 0;
      for (let k = width - 1; k >= 0; k--) {
        const bit = 1n << BigInt(k);
        if (mask & bit) {
          ones++;
          pattern += word & bit ? "1" : "0";
        } else pattern += ".";
        if (k % 4 === 0 && k) pattern += " ";
      }
      rows.push({ field: f, depth, pattern, set: ones === 1 && (word & mask) !== 0n });
    }
    const base = Math.min(...rows.map((r) => r.depth));
    rows.forEach((r) => (r.depth -= base));
    out.bits = { offset: from, length: to - from, rows };
  }

  // Parts over some of the field's bytes that are not bits: brackets under the bytes.
  if (fields.length === 1) {
    const f = fields[0]!;
    for (const c of f.children ?? [])
      if (c.length > 0 && c.bits === undefined && (c.offset > f.offset || end(c) < end(f)))
        out.spans.push({ field: c, from: c.offset - offset, to: end(c) - offset });
  }
  if (out.bits) return out;

  if (bytes.length === 4 && DOTTED.test(main)) {
    const parts = main.split(".").map(Number);
    if (parts.every((x, k) => x === bytes[k])) out.reading = "decimal";
    return out;
  }
  if (isText(bytes)) {
    out.reading = "char";
    return out;
  }
  // A whole number of up to eight bytes: say what it is when the value shown isn't it (a scaled window, a relative
  // sequence number, a protocol by name).
  if (bytes.length > 0 && bytes.length <= 8 && !main.startsWith("0x")) {
    const n = bigOf(bytes).toString();
    if (main.replaceAll(",", "") !== n && (NUMBER.test(main) || bytes.length <= 4)) out.number = n;
  }
  return out;
}
