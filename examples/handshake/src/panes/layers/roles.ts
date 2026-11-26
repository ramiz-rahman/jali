/**
 * What each row of the layers stack does, for the readout and the rows' labels: the job of each protocol's header,
 * the few fields that say where it is going, who on the way reads it, and where the protocol doesn't fit the models'
 * rows. Keyed by protocol; a protocol with no entry falls back to its first fields and says nothing it can't.
 */
import { isPrivateV4 } from "#src/packets/dissect/ip.ts";
import { valueParts } from "#src/packets/fields.ts";
import type { Field, Header, ProtoId } from "#src/packets/types.ts";
import type { StackNode } from "./model";

/** A field on the label: what it is called there, its id (a trailing `*` matches a prefix), and which part to show. */
interface Line {
  k: string;
  id: string;
  /** Show the part in brackets ("0x0002 (SYN)" shows "SYN"). */
  note?: boolean;
  /** Show the field's name after its colon ("Handshake: Client Hello" shows "Client Hello"). */
  named?: boolean;
}

export const JOBS: Partial<Record<ProtoId, { job: string; lines: Line[] }>> = {
  eth: {
    job: "Delivers it to the next device on this link, by MAC address.",
    lines: [
      { k: "From", id: "eth.src" },
      { k: "To", id: "eth.dst" },
    ],
  },
  vlan: {
    job: "Tags the frame with a virtual LAN, so one cable can carry several separate networks.",
    lines: [],
  },
  sll: {
    job: "How the capturing machine framed it: Linux's stand-in for a link header.",
    lines: [],
  },
  loop: { job: "How the capturing machine framed it: a stand-in for a link header.", lines: [] },
  arp: {
    job: "Asks everyone on this link who has an IP address, so it can learn their MAC.",
    lines: [
      { k: "Asks", id: "arp.op" },
      { k: "Who has", id: "arp.tpa" },
      { k: "Tell", id: "arp.spa" },
    ],
  },
  ip: {
    job: "Delivers it across networks to the host at the far end, by IP address.",
    lines: [
      { k: "From", id: "ip.src" },
      { k: "To", id: "ip.dst" },
      { k: "Hops left", id: "ip.ttl" },
    ],
  },
  ipv6: {
    job: "Delivers it across networks to the host at the far end, by IPv6 address.",
    lines: [
      { k: "From", id: "ipv6.src" },
      { k: "To", id: "ipv6.dst" },
      { k: "Hops left", id: "ipv6.hlim" },
    ],
  },
  icmp: {
    job: "IP's own messages: pings, and reports of what went wrong on the way.",
    lines: [
      { k: "Message", id: "icmp.type", note: true },
      { k: "Sequence", id: "icmp.seq" },
    ],
  },
  icmpv6: {
    job: "IPv6's own messages: pings, errors, and finding the neighbours and routers on a link.",
    lines: [{ k: "Message", id: "icmpv6.type", note: true }],
  },
  udp: {
    job: "Delivers it to the right program on that host, by port. No promise it arrives.",
    lines: [
      { k: "From port", id: "udp.sport" },
      { k: "To port", id: "udp.dport" },
    ],
  },
  tcp: {
    job: "Delivers it to the right program on that host, by port: all of it, and in order.",
    lines: [
      { k: "From port", id: "tcp.sport" },
      { k: "To port", id: "tcp.dport" },
      { k: "Flags", id: "tcp.flags", note: true },
      { k: "Sequence", id: "tcp.seq" },
    ],
  },
  quic: {
    job: "A transport inside UDP: reliable like TCP, and sealed almost entirely.",
    lines: [
      { k: "Packet", id: "quic.type" },
      { k: "Connection", id: "quic.dcid" },
    ],
  },
  tls: {
    job: "Seals the letter, so only the two ends can read it.",
    lines: [
      { k: "Record", id: "tls.rec0.type" },
      { k: "Message", id: "tls.rec0.hs*", named: true },
    ],
  },
  dns: {
    job: "The letter: a question about a name, or its answer.",
    lines: [
      { k: "Question", id: "dns.q0" },
      { k: "Answer", id: "dns.an0" },
    ],
  },
  dhcp: {
    job: "The letter: asking for an address on this network, or offering one.",
    lines: [
      { k: "Message", id: "dhcp.opt53*" },
      { k: "Wants", id: "dhcp.opt50*" },
      { k: "Offers", id: "dhcp.yiaddr" },
    ],
  },
  http: {
    job: "The letter: a web request, or the response to one.",
    lines: [
      { k: "Request", id: "http.request" },
      { k: "Status", id: "http.status" },
      { k: "Host", id: "http.h_host*" },
    ],
  },
};

export function jobOf(n: StackNode): string | undefined {
  if (n.ghost) return n.ghost.job;
  if (n.kind === "data") return "The letter itself: the bytes the program sent.";
  if (!n.header) return "The letter, sealed: only the two ends hold the keys to read it.";
  if (n.kind === "sealed")
    return "The rest of a record that started in an earlier packet: sealed from its first byte.";
  return JOBS[n.header.proto]?.job;
}

export function find(f: Field, id: string): Field | undefined {
  const hit = id.endsWith("*") ? f.id.startsWith(id.slice(0, -1)) : f.id === id;
  if (hit) return f;
  for (const c of f.children ?? []) {
    const found = find(c, id);
    if (found) return found;
  }
  return undefined;
}

/**
 * The part of a bracketed note worth a glance beside a value: its first clause, and not a code ("0x0800", "6")
 * or what is true of nearly every address ("unicast").
 */
function gist(note: string | undefined): string | undefined {
  const first = note?.split(/[,:;]/)[0]?.trim();
  return !first || /^(0x[0-9a-f]+|\d+|unicast|raw .*)$/i.test(first) ? undefined : first;
}

export interface LabelLine {
  k: string;
  f: Field;
  value: string;
  note?: string;
}

/** The label's lines for a header: its protocol's, or, for one we have none for, its first few fields. */
export function linesOf(h: Header): LabelLine[] {
  const spec = JOBS[h.proto]?.lines;
  const fields = spec?.length
    ? spec.flatMap((l) => {
        const f = find(h, l.id);
        return f && f.length > 0 ? [{ l, f }] : [];
      })
    : (h.children ?? [])
        .filter((f) => f.length > 0)
        .slice(0, 3)
        .map((f) => ({ l: undefined, f }));
  return fields.map(({ l, f }) => {
    const { main, note } = valueParts(f.value);
    if (l?.named) return { k: l.k, f, value: f.name.split(": ").at(-1) ?? f.name };
    return l?.note && note
      ? { k: l.k, f, value: note }
      : { k: l?.k ?? f.name, f, value: main || f.value, note: gist(note) };
  });
}

const valueOf = (stack: Header[], id: string) => {
  for (const h of stack) {
    const f = find(h, id);
    if (f) return valueParts(f.value).main;
  }
  return undefined;
};

/** Who on the way reads a row: the device, or the program, that the header is addressed to. */
export function readerOf(n: StackNode, stack: Header[]): string {
  const dst = valueOf(stack, "ip.dst") ?? valueOf(stack, "ipv6.dst");
  const port = valueOf(stack, "tcp.dport") ?? valueOf(stack, "udp.dport");
  const host = dst ? `the operating system at ${dst}` : "the operating system at the far end";
  const program = port ? `the program on port ${port}` : "the program it is for";
  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  if (n.ghost) return n.ghost.reader ?? "";
  if (!n.header) return "Only the two programs at the ends, which hold the keys.";
  switch (n.header.proto) {
    case "eth":
      return "Every switch on this link reads To and sends it that way. A router opens it, throws it away, and writes a new one for the next link.";
    case "vlan":
      return "Switches, which keep each VLAN's frames apart and take the tag off before the frame leaves the trunk.";
    case "sll":
    case "loop":
      return "No one: the capturing machine wrote it, and it was never sent.";
    case "arp": {
      const asks = /reply/i.test(valueOf(stack, "arp.op") ?? "");
      const tpa = valueOf(stack, "arp.tpa");
      return asks
        ? `Only ${tpa ?? "the device that asked"}, which asked.`
        : `Every device on this link. Only the one that has ${tpa ?? "that address"} answers.`;
    }
    case "ip":
    case "ipv6": {
      const src = valueOf(stack, "ip.src");
      const nat =
        n.header.proto === "ip" && src && dst && isPrivateV4(src) !== isPrivateV4(dst)
          ? " On the way, a router swaps the private address for its public one (NAT)."
          : "";
      return `Every router on the way reads To and passes it on, lowering Hops left by one. Only ${dst ?? "the far end"} opens it.${nat}`;
    }
    case "icmp":
    case "icmpv6":
      return `${cap(host)}. Routers send these too, to report a problem on the way.`;
    case "tcp":
      return `${cap(host)}, which puts the bytes back in order and hands them to ${program}.`;
    case "udp":
      return `${cap(host)}, which hands it, as it came, to ${program}.`;
    case "quic":
      return "Only the two programs at the ends. QUIC runs inside the program, not the operating system, and seals almost everything past the connection ID.";
    case "tls":
      return "Only the two programs at the ends. Everything between sees the record's few header bytes, and sealed bytes after them.";
    default:
      return port ? `The program listening on port ${port}.` : "The program it is for.";
  }
}

const CAVEATS: Partial<Record<ProtoId, string>> = {
  tls: "TLS doesn't fit one row. It runs on TCP and under HTTP, and does session and presentation work (a handshake, then encryption): call it 5–6. TCP/IP has no such row; RFC 1122 would put it in Application.",
  quic: "QUIC spans 4 to 6. It is a transport (streams, loss recovery, congestion control), it carries TLS 1.3's handshake inside itself, and it encrypts its own headers. And it runs on UDP, which is a transport too.",
  arp: "ARP sits between 2 and 3: it resolves network-layer addresses, but it is carried straight in Ethernet frames and never crosses a router.",
  icmp: "ICMP rides inside IP like a transport, but it belongs to the internet layer: IP's own error and diagnostic channel.",
  icmpv6:
    "ICMPv6 rides inside IPv6 like a transport, but it belongs to the internet layer, and Neighbor Discovery makes it do ARP's job too.",
  dhcp: "DHCP is an application on UDP that configures the network layer: a host uses layer 7 to get its layer 3 address.",
};

/** Where the models stop fitting, for this row: what the capture can't hold, or the row a protocol misses. */
export function caveatOf(n: StackNode): { label: string; text: string } | undefined {
  if (n.ghost) return n.ghost.note;
  const text = n.header ? CAVEATS[n.header.proto] : undefined;
  return text ? { label: "Doesn't fit", text } : undefined;
}
