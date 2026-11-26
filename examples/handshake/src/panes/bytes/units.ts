/**
 * What the bytes pane targets. A packet's bytes, read as the things a person points at: units, each a run of bytes
 * with one meaning, in byte order.
 *
 * A header's fields are walked down for as long as they split their bytes cleanly: TCP's options into each option,
 * a TLS extension into its type, length and contents, an HTTP request line into method, target and version. A field
 * whose parts share bytes stays whole and explains them: a MAC address with its vendor prefix and its I/G and U/L
 * bits, IPv4's flags. Fields that share bytes side by side (IPv4's version and header length in one byte, TCP's
 * header length and flags in two) are one unit, read bit by bit. Bytes inside a field that none of its parts claims
 * (the spaces in a request line) point at that field.
 *
 * The header strip is the headers in byte order, with whatever no header claims (an Ethernet trailer) as a segment
 * of its own.
 */
import { displayLayer } from "#src/packets/fields.ts";
import type { Field, Header, Layer, Packet } from "#src/packets/types.ts";

export interface Unit {
  /** What pointing at it lights: its field, or the first of the fields that share its bytes. */
  id: string;
  /** The fields over these bytes: one, or several that share them. */
  fields: Field[];
  /** "Destination", or the shared fields' names: "Version · Header length". */
  title: string;
  offset: number;
  length: number;
  layer: Layer;
  /** Its position in byte order, from 0. */
  n: number;
}

export interface Units {
  list: Unit[];
  /** Each byte's unit, by position in `list`, or -1. */
  at: number[];
  /** What pointing at each byte lights: its unit, or the field around bytes no unit claims. */
  point: (string | undefined)[];
  /** Each byte's block, for drawing: bytes in one block are one run, with a break wherever the block changes. */
  block: number[];
  /** The unit of any field in it or under it. */
  byField: Map<string, Unit>;
  byId: Map<string, Field>;
  /** Each field's header. */
  headerOf: Map<string, Header>;
  /** Each field's parent, for its path. */
  parentOf: Map<string, Field>;
}

const cache = new WeakMap<Packet, Units>();

const withBytes = (fs: readonly Field[] | undefined) => (fs ?? []).filter((f) => f.length > 0);
const end = (f: { offset: number; length: number }) => f.offset + f.length;

/** Fields in byte order, grouped where their bytes overlap. */
function clusters(fields: Field[]): Field[][] {
  const sorted = [...fields].sort((a, b) => a.offset - b.offset || b.length - a.length);
  const out: Field[][] = [];
  let reach = -1;
  for (const f of sorted) {
    const last = out.at(-1);
    if (last && f.offset < reach) last.push(f);
    else out.push([f]);
    reach = Math.max(reach, end(f));
  }
  // Within a group, the order the header lists them: TCP's header length before its flags.
  for (const c of out) c.sort((a, b) => fields.indexOf(a) - fields.indexOf(b));
  return out;
}

/** A field is walked into when its parts are whole bytes that don't overlap: then each part is its own thing. */
function splits(f: Field): boolean {
  const kids = withBytes(f.children);
  if (!kids.length || kids.some((k) => k.bits !== undefined)) return false;
  // One part over all of the field's bytes adds nothing to point at.
  if (kids.length === 1 && kids[0]!.offset === f.offset && kids[0]!.length === f.length)
    return false;
  return clusters(kids).every((c) => c.length === 1);
}

export function unitsOf(p: Packet): Units {
  const known = cache.get(p);
  if (known) return known;
  const n = p.data.length;
  const headerOf = new Map<string, Header>();
  const parentOf = new Map<string, Field>();
  const byId = new Map<string, Field>();
  const walk = (f: Field, h: Header) => {
    byId.set(f.id, f);
    headerOf.set(f.id, h);
    for (const c of f.children ?? []) {
      parentOf.set(c.id, f);
      walk(c, h);
    }
  };
  for (const h of p.headers) walk(h, h);

  const list: Unit[] = [];
  const at: number[] = Array.from({ length: n }, () => -1);
  const point: (string | undefined)[] = Array.from({ length: n });
  const block: number[] = Array.from({ length: n }, () => -1);
  const byField = new Map<string, Unit>();
  let gaps = 0;

  const add = (fields: Field[], layer: Layer) => {
    const offset = Math.min(...fields.map((f) => f.offset));
    const length = Math.max(...fields.map(end)) - offset;
    const first = fields[0]!;
    const unit: Unit = {
      id: first.id,
      fields,
      title: fields.map((f) => f.name).join(" · "),
      offset,
      length,
      layer,
      n: list.length,
    };
    list.push(unit);
    const mark = (f: Field) => {
      byField.set(f.id, unit);
      f.children?.forEach(mark);
    };
    fields.forEach(mark);
    for (let i = offset; i < Math.min(offset + length, n); i++) {
      at[i] = unit.n;
      point[i] = unit.id;
      block[i] = unit.n;
    }
  };

  // Inside a field: its parts, then a run of its own for each gap they leave, pointing at it.
  const inside = (f: Field) => {
    for (const c of clusters(withBytes(f.children))) {
      const g = c[0]!;
      if (c.length > 1) add(c, g.layer);
      else if (splits(g)) inside(g);
      else add([g], g.layer);
    }
    let run = -1;
    for (let i = f.offset; i < Math.min(end(f), n); i++) {
      if (at[i] !== -1 || point[i] !== undefined) {
        run = -1;
        continue;
      }
      if (run === -1) run = n + gaps++;
      block[i] = run;
      point[i] = f.id;
    }
  };

  for (const h of p.headers) {
    if (h.proto === "frame" || !h.length) continue;
    // A header with no fields of its own (a payload nobody reads) is one thing to point at.
    if (withBytes(h.children).length) inside(h);
    else add([h], displayLayer(h));
  }

  const out: Units = { list, at, point, block, byField, byId, headerOf, parentOf };
  cache.set(p, out);
  return out;
}

const isHeader = (f: Field, u: Units) => u.headerOf.get(f.id) === f;

/** The names from below the header down to a field's parent: where it sits, for the readout's kicker. */
export function pathNames(u: Units, f: Field): string[] {
  const names: string[] = [];
  for (let up = u.parentOf.get(f.id); up && !isHeader(up, u); up = u.parentOf.get(up.id))
    names.unshift(up.name);
  return names;
}

/** The unit `dir` steps from the one holding byte `from`, or the first or last when nothing is targeted. */
export function stepUnit(u: Units, from: number | undefined, dir: number): Unit | undefined {
  if (!u.list.length) return undefined;
  if (from === undefined) return dir < 0 ? u.list.at(-1) : u.list[0];
  const here = u.at[from] ?? -1;
  if (here < 0) {
    // On bytes no unit claims: the nearest unit that way.
    return dir > 0 ? u.list.find((x) => x.offset > from) : u.list.findLast((x) => x.offset < from);
  }
  return u.list[Math.max(0, Math.min(u.list.length - 1, here + dir))];
}

/** The unit over byte `i`, if there is one. */
export const unitAt = (u: Units, i: number): Unit | undefined => u.list[u.at[i] ?? -1];

/** The units a field holds, in byte order: a header's or a group's contents, to choose from. */
export const unitsIn = (u: Units, f: Field): Unit[] =>
  u.list.filter((x) => x.offset >= f.offset && end(x) <= end(f));

export interface Segment {
  /** Absent for bytes no header claims. */
  header?: Header;
  offset: number;
  length: number;
  /** The colour it is labelled in. */
  layer?: Layer;
  label: string;
}

/** The headers in byte order, as the strip over the dump draws them, gaps between them as segments of their own. */
export function segmentsOf(p: Packet, length: number): Segment[] {
  const hs = p.headers
    .filter((h) => h.proto !== "frame" && h.length > 0)
    .sort((a, b) => a.offset - b.offset);
  const out: Segment[] = [];
  let at = 0;
  const gap = (stop: number) => {
    if (stop > at)
      out.push({ offset: at, length: stop - at, label: at === 0 ? "Unparsed" : "Trailer" });
  };
  for (const h of hs) {
    const start = Math.max(h.offset, at);
    const stop = Math.min(end(h), length);
    if (stop <= start) continue;
    gap(start);
    out.push({
      header: h,
      offset: start,
      length: stop - start,
      layer: displayLayer(h),
      label: h.short,
    });
    at = stop;
  }
  gap(length);
  return out;
}
