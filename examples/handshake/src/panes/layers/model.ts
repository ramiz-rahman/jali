/**
 * The layers pane's model: a packet's headers as a stack of rows, one per layer of wrapping, all on one byte axis.
 *
 * Each row is what one layer sees: its own header, then everything it carries as payload. The innermost row is the
 * letter (the data, or bytes sealed so only the two ends can read them); the outermost is the frame as it leaves,
 * byte for byte. So the stack shows the nesting and the wire order at once, and a header's bytes in one row are
 * plain payload in every row under it.
 *
 * Every OSI layer the packet leaves empty gets a lane too, in its place among the rows: so the stack always reads 7
 * down to 1, and says why a layer has nothing in it (the physical layer is never captured; no internet protocol does
 * only session work; plain HTTP is not encoded or sealed).
 *
 * What each row is for, and who on the way reads it, is roles.ts.
 */
import type { Header, Layer, ProtoId } from "#src/packets/types.ts";

export type Band = Exclude<Layer, "crypt">;

/**
 * A run of bytes on a row: the row's own header, what it carries, a sealed or plain letter, Ethernet's filler, the
 * whole frame as signal (the physical layer), or nothing (a layer the packet leaves empty).
 */
export type SpanKind = "head" | "inside" | "sealed" | "data" | "pad" | "signal" | "absent";

export interface Span {
  from: number;
  to: number;
  kind: SpanKind;
}

export interface StackNode {
  /** The header's id, or `sealed@<from>` / `data@<from>` for a letter no dissector named. */
  id: string;
  header?: Header;
  name: string;
  /** `signal` and `absent` are OSI layers with no header in the capture: see `lanes`. */
  kind: "header" | "sealed" | "data" | "signal" | "absent";
  band: Band;
  osi: [number, number];
  /** Rows from the outside: 0 is the frame. -1 for a layer with no header. */
  depth: number;
  from: number;
  to: number;
  /** Bytes of its own header (all of it, for a letter). */
  head: number;
  /** Bytes it carries for the rows above it. */
  inside: number;
  /** Filler past what it carries: Ethernet's minimum frame. */
  pad: number;
  spans: Span[];
  /** For a layer with no header: what it does here, or why it is empty, and who reads it. */
  ghost?: { job: string; reader?: string; note?: { label: string; text: string } };
}

export interface StackModel {
  /** The headers' rows, outermost first. */
  rows: StackNode[][];
  /** The rows with every OSI layer they leave empty slotted in where it belongs, the physical layer first. */
  lanes: StackNode[][];
  nodes: StackNode[];
  /** Every byte offset a span starts or ends at, 0 and the total included. */
  cuts: number[];
  total: number;
  /** Bytes of the headers below the application. */
  headers: number;
  pad: number;
  /** What is left: the letter. */
  letter: number;
  /** What the letter is ("HTTP", "DNS", "data"), and whether most of it is sealed. */
  letterName: string;
  sealed: boolean;
}

/** Which OSI rows each protocol sits on. */
export const OSI_ROW: Partial<Record<ProtoId, [number, number]>> = {
  eth: [2, 2],
  vlan: [2, 2],
  sll: [2, 2],
  loop: [2, 2],
  arp: [2, 3],
  ip: [3, 3],
  ipv6: [3, 3],
  icmp: [3, 3],
  icmpv6: [3, 3],
  udp: [4, 4],
  tcp: [4, 4],
  quic: [4, 6],
  tls: [5, 6],
  dns: [7, 7],
  dhcp: [7, 7],
  http: [7, 7],
};

export const OSI_NAMES = [
  "",
  "Physical",
  "Data link",
  "Network",
  "Transport",
  "Session",
  "Presentation",
  "Application",
] as const;

export const BAND_NAMES: Record<Band, string> = {
  link: "Link",
  net: "Internet",
  transport: "Transport",
  app: "Application",
};

export const bandOf = ([lo]: [number, number]): Band =>
  lo >= 5 ? "app" : lo === 4 ? "transport" : lo === 3 ? "net" : "link";

export const osiText = ([lo, hi]: [number, number]) => (lo === hi ? `${lo}` : `${lo}–${hi}`);

/** A protocol we have no row for takes the rows above the one it is inside. */
const osiOf = (proto: ProtoId, parent?: [number, number]): [number, number] =>
  OSI_ROW[proto] ?? [Math.min(7, (parent?.[1] ?? 1) + 1), 7];

interface Tree {
  h: Header;
  inside: Tree[];
}

/** The headers as a tree: each inside the nearest one before it whose carried bytes hold its start. */
function treeOf(stack: Header[]): Tree[] {
  const roots: Tree[] = [];
  const open: Tree[] = [];
  for (const h of stack) {
    const node: Tree = { h, inside: [] };
    while (open.length) {
      const p = open.at(-1)!.h;
      if (h.offset >= p.offset + p.length && h.offset < p.offset + p.extent) break;
      open.pop();
    }
    (open.at(-1)?.inside ?? roots).push(node);
    open.push(node);
  }
  return roots;
}

/**
 * The stack for a packet's headers (outermost first, as `stackOf` gives them), `total` bytes long, with each byte's
 * layer so sealed bytes can be told from plain ones.
 */
export function stackModel(
  stack: Header[],
  total: number,
  layerAt: readonly (Layer | undefined)[],
): StackModel {
  const nodes: StackNode[] = [];
  const sealedIn = (from: number, to: number) => {
    let n = 0;
    for (let i = from; i < to; i++) if (layerAt[i] === "crypt") n++;
    return n;
  };
  const letter = (
    kind: "sealed" | "data",
    from: number,
    to: number,
    depth: number,
    parent: [number, number],
  ) => {
    const osi: [number, number] = kind === "sealed" ? [7, 7] : osiOf("data", parent);
    nodes.push({
      id: `${kind}@${from}`,
      name: kind === "sealed" ? "Sealed" : "Data",
      kind,
      band: "app",
      osi,
      depth,
      from,
      to,
      head: to - from,
      inside: 0,
      pad: 0,
      spans: [{ from, to, kind }],
    });
  };

  const walk = (t: Tree, depth: number, parent?: [number, number]) => {
    const { h } = t;
    const osi = osiOf(h.proto, parent);
    const band = bandOf(osi);
    const end = Math.min(total, h.offset + h.extent);
    const ownEnd = Math.min(end, h.offset + h.length);
    if (h.proto === "data") {
      nodes.push({
        id: h.id,
        header: h,
        name: "Data",
        kind: "data",
        band: "app",
        osi,
        depth,
        from: h.offset,
        to: end,
        head: end - h.offset,
        inside: 0,
        pad: 0,
        spans: [{ from: h.offset, to: end, kind: "data" }],
      });
      return;
    }
    // A header whose own bytes are mostly ciphertext (a TLS record, a QUIC packet) is a header and a sealed letter:
    // split where the sealing starts. All of it sealed (a record continued from an earlier packet): the whole is.
    let headEnd = ownEnd;
    if (sealedIn(h.offset, ownEnd) * 2 > ownEnd - h.offset) {
      let c = h.offset;
      while (c < ownEnd && layerAt[c] !== "crypt") c++;
      headEnd = c;
    }
    if (headEnd === h.offset && ownEnd > h.offset) {
      nodes.push({
        id: h.id,
        header: h,
        name: h.short,
        kind: "sealed",
        band,
        osi,
        depth,
        from: h.offset,
        to: end,
        head: end - h.offset,
        inside: 0,
        pad: 0,
        spans: [{ from: h.offset, to: end, kind: "sealed" }],
      });
      return;
    }
    const kids = t.inside.reduce(
      (n, c) => n + Math.max(0, Math.min(c.h.extent, end - c.h.offset)),
      0,
    );
    const loose = Math.max(0, end - ownEnd - kids);
    // Bytes a link header carries past everything inside it: the frame padded to its minimum.
    const pad = loose > 0 && t.inside.length && band === "link" ? loose : 0;
    const node: StackNode = {
      id: h.id,
      header: h,
      name: h.short,
      kind: "header",
      band,
      osi,
      depth,
      from: h.offset,
      to: end,
      head: headEnd - h.offset,
      inside: end - headEnd - pad,
      pad,
      spans: [],
    };
    node.spans.push({ from: h.offset, to: headEnd, kind: "head" });
    if (node.inside > 0) node.spans.push({ from: headEnd, to: end - pad, kind: "inside" });
    if (pad) node.spans.push({ from: end - pad, to: end, kind: "pad" });
    nodes.push(node);
    if (headEnd < ownEnd) letter("sealed", headEnd, ownEnd, depth + 1, osi);
    for (const c of t.inside) walk(c, depth + 1, osi);
    if (loose > 0 && !pad) {
      const from = end - loose;
      letter(sealedIn(from, end) * 2 > loose ? "sealed" : "data", from, end, depth + 1, osi);
    }
  };
  for (const t of treeOf(stack)) walk(t, 0);

  const rows: StackNode[][] = [];
  for (const n of nodes) (rows[n.depth] ??= []).push(n);
  for (const r of rows) r.sort((a, b) => a.from - b.from);

  const cutSet = new Set([0, total]);
  for (const n of nodes) for (const s of n.spans) cutSet.add(s.from).add(s.to);
  const cuts = [...cutSet].filter((c) => c >= 0 && c <= total).sort((a, b) => a - b);

  // Counted byte by byte, by the layer the dissector gave each (as the bytes pane colours them): a QUIC packet's
  // decrypted frames are the letter, not its header.
  const padded = new Set<number>();
  for (const n of nodes)
    for (const s of n.spans)
      if (s.kind === "pad") for (let i = s.from; i < s.to; i++) padded.add(i);
  let headers = 0;
  let sealedBytes = 0;
  for (let i = 0; i < total; i++) {
    if (padded.has(i)) continue;
    const l = layerAt[i];
    if (l === "link" || l === "net" || l === "transport") headers++;
    else if (l === "crypt") sealedBytes++;
  }
  const pad = padded.size;
  const letterBytes = Math.max(0, total - headers - pad);
  const sealed = letterBytes > 0 && sealedBytes * 2 > letterBytes;
  const named = [
    ...new Set(nodes.filter((n) => n.kind === "header" && n.band === "app").map((n) => n.name)),
  ];
  const letterName = named.join(" and ") || (sealed ? "" : "data");

  // The layers no row covers, each slotted in under the first row that sits above it.
  const covered = new Set<number>();
  for (const n of nodes) for (let k = n.osi[0]; k <= n.osi[1]; k++) covered.add(k);
  const inner = nodes.findLast((n) => n.kind === "header")?.name ?? "its";
  const say = { stack, total, letter: letterBytes, letterName, sealed, inner };
  const lanes: StackNode[][] = rows.map((r) => r);
  for (let k = 1; k <= 7; k++) {
    if (k > 1 && covered.has(k)) continue;
    const at = rows.findIndex((r) => Math.min(...r.map((n) => n.osi[0])) > k);
    const ghost = ghostOf(k, say);
    lanes.splice(at < 0 ? lanes.length : lanes.indexOf(rows[at]!), 0, [ghost]);
  }

  return {
    rows,
    lanes,
    nodes,
    cuts,
    total,
    headers,
    pad,
    letter: letterBytes,
    letterName,
    sealed,
  };
}

/** What a stack knows about the packet, for saying why a layer is empty. */
interface Say {
  stack: Header[];
  total: number;
  letter: number;
  letterName: string;
  sealed: boolean;
  /** The innermost header's name. */
  inner: string;
}

/** OSI layer `k`, which no header in the capture sits on: the physical layer as signal, or an empty lane. */
function ghostOf(k: number, s: Say): StackNode {
  const has = (p: ProtoId) => s.stack.some((h) => h.proto === p);
  const link = s.stack[0]?.proto;
  const base = {
    id: `osi@${k}`,
    name: OSI_NAMES[k] ?? `Layer ${k}`,
    band: bandOf([k, k]),
    osi: [k, k] as [number, number],
    depth: -1,
    from: 0,
    to: s.total,
    inside: 0,
    pad: 0,
  };
  const empty = (job: string): StackNode => ({
    ...base,
    kind: "absent",
    head: 0,
    spans: [{ from: 0, to: s.total, kind: "absent" }],
    ghost: { job },
  });

  if (k === 1) {
    if (link === "loop")
      return empty(
        "Nothing here: this packet never left the machine. Loopback has no wire, so no signal.",
      );
    return {
      ...base,
      kind: "signal",
      head: s.total,
      spans: [{ from: 0, to: s.total, kind: "signal" }],
      ghost: {
        job: "Sends the frame as signal: pulses on copper, light in a fibre, or radio for Wi-Fi. It adds no header, only timing.",
        reader:
          "Every network card and switch port on this link, bit by bit, before anything above it.",
        note: {
          label: "Not captured",
          text:
            link === "eth"
              ? "A capture starts above this layer: the network card strips the 8 B preamble before the frame and the 4 B checksum after it, and Wi-Fi's 802.11 header is swapped for Ethernet's before you see it."
              : "A capture starts above this layer: the network card strips what the signal adds before the operating system sees the frame.",
        },
      },
    };
  }
  if (k === 7 && !s.letter)
    return empty(`Nothing here: the packet carries no letter, only ${s.inner}'s own header.`);
  if (k === 6) {
    if (!s.letter) return empty("Nothing here: there is no letter to encode or seal.");
    if (!s.sealed)
      return empty(
        `Nothing here: the ${s.letterName} goes as it was written, so anyone on the way can read it. Over TLS, as HTTPS is, this is where it would be sealed.`,
      );
  }
  if (k === 5) {
    const how = has("tcp")
      ? ": TCP's handshake opens it, and the program keeps track of the rest."
      : has("udp")
        ? ", and UDP has no conversation at all: the program keeps track of its own."
        : ".";
    return empty(
      `Nothing here. OSI keeps a layer for opening and closing a conversation, but no internet protocol does only that${how}`,
    );
  }
  if (k === 4)
    return empty(
      `Nothing here: ${s.inner} is answered by the operating system itself, not a program, so it needs no port.`,
    );
  if (k === 2) return empty("Nothing here: the capture didn't keep the link header.");
  return empty("Nothing here.");
}

/** Where a byte offset lands on the axis: every span gets `--mw` at least, and shares the rest by its bytes. */
export function axisPos(cuts: readonly number[], total: number, byte: number): string {
  const k = Math.max(
    0,
    cuts.findIndex((c) => c >= byte),
  );
  const n = cuts.length - 1;
  const share = total ? byte / total : 0;
  return `calc(${k} * var(--mw) + ${share.toFixed(5)} * (100cqw - ${n} * var(--mw)))`;
}
