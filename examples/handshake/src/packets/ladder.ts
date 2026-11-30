/**
 * A capture's main conversation as a sequence diagram: who sent what, when, and how many round trips the handshake
 * took before the request could leave. The main conversation is the busiest TCP stream or QUIC connection; a
 * capture without one (DNS lookups, traceroute, joining a network) shows everything to and from the capturing host.
 */
import type { Capture, Packet } from "./types";
import { isRetransmission } from "./tcp-analysis";

export interface Arrow {
  n: number;
  /** From the capturing host (left) to the other side (right). */
  out: boolean;
  /** Seconds since the conversation's first packet. */
  t: number;
  label: string;
  /** Who it is from or to, when the right-hand side is "the network". */
  peer?: string;
  encrypted: boolean;
  flagged: boolean;
}

export interface Phase {
  label: string;
  from: number;
  to: number;
}

/**
 * A stretch of the conversation that does one job (the handshake, the request, a loss and its recovery, the
 * teardown; on a host's own traffic, one protocol's exchange), named and said in a sentence. `from` and `to` are
 * indexes into the arrows, inclusive; the chapters cover every arrow, in order.
 */
export interface Chapter {
  title: string;
  what: string;
  from: number;
  to: number;
}

export interface LadderModel {
  /** Which conversation: a stream's key, or HOST. */
  key: string;
  /** The capturing host's own traffic, to and from the network, rather than one conversation. */
  hostView: boolean;
  /** The capture point's side, on the left, and the other. */
  left: string;
  right: string;
  /** What each side is: client or server, or this host and the network. */
  roles: [string, string];
  arrows: Arrow[];
  chapters: Chapter[];
  /** Packets of the capture not in this conversation. */
  omitted: number;
  /** The round-trip time from the capture point (seconds). */
  rtt?: number;
  /**
   * How it was found: timed across the handshake, or estimated from the quickest ACK of data when the handshake
   * wasn't captured (or the capture point is the server's end). Only a handshake's round trips draw the V.
   */
  rttFrom?: "handshake" | "acks";
  phases: Phase[];
  /** The first packet from the client that carries the application's request, and the response's first byte. */
  request?: number;
  response?: number;
  /** What the round trips add up to, in a sentence. */
  summary: string;
}

const has = (p: Packet, proto: string) => p.protos.has(proto as never);

/** The short label on an arrow: the handshake step or message, not the whole Info line. */
export function arrowLabel(p: Packet): string {
  const flagged = p.analysis.map((a) => a.label.replace(/^TCP /, "")).join(", ");
  if (flagged && !has(p, "http")) return flagged;
  if (has(p, "quic")) {
    const parts = p.headers
      .filter((h) => h.proto === "quic")
      .map((h) => h.value.split(",")[0] ?? "");
    const kinds = parts.map((x) => (x.startsWith("1-RTT") ? "1-RTT" : x)).join(" + ");
    const hello = /Client Hello|Server Hello/.exec(p.info)?.[0];
    return hello ? `${kinds} · ${hello.replace(" ", "")}` : kinds;
  }
  // TLS picked up mid-stream: the record boundaries are lost, so what the dissector found there is just data.
  if (has(p, "tls") && /Unknown \(\d+\)|Record type \(\d+\)/.test(p.info)) return "Data";
  if (has(p, "tls")) {
    return p.info
      .replace(/\(SNI=[^)]*\)/, "")
      .replace(/Client Hello/g, "ClientHello")
      .replace(/Server Hello/g, "ServerHello")
      .replace(/Change Cipher Spec/g, "CCS")
      .replace(/Application Data/g, "Encrypted")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (has(p, "http"))
    return p.info
      .replace(/^\[[^\]]*\]\s*/, "")
      .replace(/ HTTP\/1\.1$/, "")
      .replace(/^HTTP\/1\.1 /, "");
  if (has(p, "tcp") && p.tcp?.len && !(p.tcp.flags & 0x07)) return "Data";
  if (has(p, "tcp"))
    return /\[([^\]]+)\]/.exec(p.info.replace(/^(\[[^\]]*\]\s*)+/, ""))?.[1] ?? "TCP";
  if (has(p, "dns")) {
    const q = /(A|AAAA|HTTPS|MX|TXT|NS|CNAME) (\S+)/.exec(p.info);
    if (p.info.includes("response"))
      return p.info.includes("NXDOMAIN") ? "NXDOMAIN" : `${q?.[1] ?? ""} answer`;
    return `${q?.[1] ?? ""}? ${q?.[2] ?? ""}`;
  }
  if (has(p, "dhcp")) return /DHCP (\w+)/.exec(p.info)?.[1] ?? "DHCP";
  if (has(p, "arp"))
    return p.info.startsWith("Who has")
      ? `ARP who-has`
      : p.info.includes("Announcement")
        ? "ARP announce"
        : "ARP reply";
  if (has(p, "icmpv6")) return p.info.replace(/ for .*| 2001.*/, "");
  if (has(p, "icmp")) {
    if (p.info.startsWith("Time-to-live")) return "Time Exceeded";
    if (p.info.includes("Port unreachable")) return "Port Unreachable";
    return p.info.replace(/ id=.*/, "");
  }
  if (p.info.includes("traceroute")) return `Probe TTL ${ttlOf(p)}`;
  return p.protocol;
}

function ttlOf(p: Packet): string {
  const ip = p.headers.find((h) => h.proto === "ip");
  return ip?.children?.find((f) => f.id === "ip.ttl")?.value ?? "?";
}

const isEncrypted = (p: Packet) =>
  p.headers.some(
    (h) => h.children?.some((f) => f.layer === "crypt" && f.length > 0) || h.layer === "crypt",
  );

/** An endpoint key ("addr|port") as people write it: 10.0.0.2:443, or [2001:db8::1]:443 so the port stands apart; a bare address as it is. */
export function endpointLabel(key: string): string {
  const bar = key.lastIndexOf("|");
  if (bar < 0) return key;
  const addr = key.slice(0, bar);
  return `${addr.includes(":") ? `[${addr}]` : addr}:${key.slice(bar + 1)}`;
}

function endpoints(p: Packet) {
  return p.flow?.sport !== undefined
    ? [`${p.flow.src}|${p.flow.sport}`, `${p.flow.dst}|${p.flow.dport}`]
    : [p.src, p.dst];
}

/**
 * The capturing host: its MAC, and its IP. A DHCP client asking for an address is the host. Otherwise it is a MAC
 * that sends from only a few addresses of its own (a router's MAC is on every packet from the internet too, as often
 * as the host's or more, but those carry hundreds of senders' addresses), and among those the one that acts most
 * like a client, sending from a high port to a service's low one, then the one that sends most. Its IP is the one
 * it sends from most.
 */
function captureHost(packets: Packet[]): { mac?: string; ip?: string } {
  const sent = new Map<string, { count: number; asks: number; ips: Map<string, number> }>();
  let dhcp: string | undefined;
  const broadcast = (m: string) =>
    m.startsWith("ff:ff") || m.startsWith("33:33") || m.startsWith("01:00:5e");
  for (const p of packets) {
    const eth = p.headers.find((h) => h.proto === "eth");
    const src = eth?.value.split(" → ")[0];
    if (!src || broadcast(src)) continue;
    let me = sent.get(src);
    if (!me) sent.set(src, (me = { count: 0, asks: 0, ips: new Map() }));
    me.count++;
    const { sport, dport } = p.flow ?? {};
    if (sport !== undefined && dport !== undefined && sport > dport && dport < 1024) me.asks++;
    if (p.flow?.src) me.ips.set(p.flow.src, (me.ips.get(p.flow.src) ?? 0) + 1);
    if (!dhcp && has(p, "dhcp") && /Discover|Request/.test(p.info)) dhcp = src;
  }
  const own = [...sent.entries()].filter(([, v]) => v.ips.size <= 4);
  const pickFrom = own.length ? own : [...sent.entries()];
  const mac =
    dhcp ?? pickFrom.sort((x, y) => y[1].asks - x[1].asks || y[1].count - x[1].count)[0]?.[0];
  const ips = mac ? sent.get(mac)?.ips : undefined;
  const ip = ips
    ? [...ips.entries()]
        .filter(([a]) => a !== "0.0.0.0" && !a.startsWith("fe80"))
        // IPv4 first: the address people know their machine by.
        .sort(
          (x, y) => Number(x[0].includes(":")) - Number(y[0].includes(":")) || y[1] - x[1],
        )[0]?.[0]
    : undefined;
  if (mac) return { mac, ip };
  // No Ethernet: the IP in the most flows.
  const counts = new Map<string, number>();
  for (const p of packets)
    if (p.flow) for (const x of [p.flow.src, p.flow.dst]) counts.set(x, (counts.get(x) ?? 0) + 1);
  return { ip: [...counts.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] };
}

/** A conversation the ladder can draw: one TCP stream or QUIC connection, or the capturing host's own traffic. */
export interface Conversation {
  key: string;
  label: string;
  count: number;
  /** Its handshake was captured, so its round trip can be measured. */
  handshake: boolean;
}

/** The key of everything to and from the capturing host, for a capture (or a packet) with no stream to draw. */
export const HOST = "host";

const streamKey = (p: Packet) =>
  p.stream && (p.stream.transport === "tcp" || has(p, "quic"))
    ? `${p.stream.transport}:${p.stream.index}`
    : undefined;

interface Grouped {
  streams: Map<string, Packet[]>;
  list: Conversation[];
}
const grouped = new WeakMap<Capture, Grouped>();

function groupOf(capture: Capture): Grouped {
  let g = grouped.get(capture);
  if (g) return g;
  const streams = new Map<string, Packet[]>();
  for (const p of capture.packets) {
    const key = streamKey(p);
    if (!key) continue;
    let list = streams.get(key);
    if (!list) streams.set(key, (list = []));
    list.push(p);
  }
  const host = captureHost(capture.packets);
  const list: Conversation[] = [...streams.entries()]
    .filter(([, ps]) => ps.length >= 2)
    .map(([key, ps]) => {
      const first = ps[0]!;
      const [a = "", b = ""] = endpoints(first);
      // Named by its far end: the side that isn't the capturing host.
      const far = a.startsWith(`${host.ip ?? "-"}|`) ? b : a;
      const proto = ps.some((p) => has(p, "quic"))
        ? "QUIC"
        : ps.some((p) => has(p, "tls"))
          ? "TLS"
          : ps.some((p) => has(p, "http"))
            ? "HTTP"
            : "TCP";
      return {
        key,
        label: `${endpointLabel(far)} · ${proto} · ${ps.length} packets`,
        count: ps.length,
        handshake: ps.some((p) => opening(p)),
      };
    })
    // The ones whose handshake was captured first (they tell the whole story), then the busiest.
    .sort((x, y) => +y.handshake - +x.handshake || y.count - x.count);
  list.push({
    key: HOST,
    label: "Everything to and from this host",
    count: 0,
    handshake: false,
  });
  g = { streams, list };
  grouped.set(capture, g);
  return g;
}

/** The conversations in a capture the ladder can draw, the best to start with first. */
export const conversationsOf = (capture: Capture): Conversation[] => groupOf(capture).list;

/** The conversation a packet belongs to, if it is one the ladder draws on its own. */
export function conversationOf(capture: Capture, n: number): string | undefined {
  const p = capture.packets[n - 1];
  const key = p && streamKey(p);
  return key && groupOf(capture).list.some((c) => c.key === key) ? key : undefined;
}

/** What the ladder starts on: the best conversation with a handshake's worth of packets, else the host's traffic. */
export function defaultConversation(capture: Capture): string {
  const best = groupOf(capture).list[0];
  return best && best.key !== HOST && best.count >= 3 ? best.key : HOST;
}

/** A SYN, or a QUIC Initial carrying a ClientHello: the conversation's opening was captured. */
const opening = (p: Packet) =>
  (p.tcp !== undefined && (p.tcp.flags & 0x12) === 0x02) ||
  (has(p, "quic") && p.info.includes("Client Hello"));

const ladders = new WeakMap<Capture, Map<string, LadderModel>>();

/** A conversation's ladder (the capture's default one unless named), worked out once and kept. */
export function ladderOf(capture: Capture, key = defaultConversation(capture)): LadderModel {
  let kept = ladders.get(capture);
  if (!kept) ladders.set(capture, (kept = new Map()));
  let model = kept.get(key);
  if (!model) {
    const ps = key === HOST ? undefined : groupOf(capture).streams.get(key);
    model = ps && ps.length ? conversation(capture, ps, key) : hostView(capture);
    kept.set(key, model);
  }
  return model;
}

/** The side that opened the conversation: the SYN's sender; else the side on the higher (ephemeral) port. */
function clientOf(ps: Packet[]): string {
  const syn = ps.find((p) => p.tcp && (p.tcp.flags & 0x12) === 0x02);
  if (syn) return endpoints(syn)[0] ?? "";
  const first = ps[0];
  if (!first) return "";
  const [a = "", b = ""] = endpoints(first);
  const port = (e: string) => Number(e.split("|")[1] ?? 0);
  return port(a) >= port(b) ? a : b;
}

/**
 * The round trip from the capture point when the handshake wasn't captured: the quickest ACK of data the capture
 * point's side sent (an ACK can't come back sooner than a round trip). Undefined when its side sent no data.
 */
function rttFromAcks(ps: Packet[], left: string): number | undefined {
  let best: number | undefined;
  ps.forEach((p, i) => {
    if (!p.tcp || p.tcp.len === 0 || endpoints(p)[0] !== left || p.analysis.length) return;
    const want = p.tcp.seq + p.tcp.len;
    for (let j = i + 1; j < Math.min(ps.length, i + 400); j++) {
      const q = ps[j]!;
      if (endpoints(q)[0] === left || !q.tcp || !(q.tcp.flags & 0x10)) continue;
      if (q.tcp.ack >= want) {
        const dt = q.rel - p.rel;
        if (dt > 0 && (best === undefined || dt < best)) best = dt;
        break;
      }
    }
  });
  return best;
}

function conversation(capture: Capture, ps: Packet[], key: string): LadderModel {
  const first = ps[0];
  const client = clientOf(ps);
  const [a = "", b = ""] = first ? endpoints(first) : [];
  const server = a === client ? b : a;
  // The capture point on the left: the capturing host's end when it is one of the two, else the client's.
  const host = captureHost(capture.packets).ip;
  const left = host && server.startsWith(`${host}|`) ? server : client;
  const right = left === client ? server : client;
  const fromClient = (p: Packet) => endpoints(p)[0] === client;
  const t0 = first?.rel ?? 0;
  const arrows: Arrow[] = ps.map((p) => ({
    n: p.n,
    out: endpoints(p)[0] === left,
    t: p.rel - t0,
    label: arrowLabel(p),
    encrypted: isEncrypted(p),
    flagged: p.analysis.length > 0,
  }));
  const phases: Phase[] = [];
  let rtt: number | undefined;
  const at = (n: number) => ps.find((p) => p.n === n);
  const isClient = (x: Arrow) => (left === client ? x.out : !x.out);
  const byLabel = (re: RegExp, client: boolean, after = 0) =>
    arrows.find((x) => isClient(x) === client && x.n > after && re.test(x.label));
  // The handshake, by its flags: the client's SYN, then the server's SYN-ACK.
  const flagged = (want: number, client: boolean, after = 0) => {
    const i = ps.findIndex(
      (p, k) =>
        p.n > after && p.tcp && (p.tcp.flags & 0x12) === want && isClient(arrows[k]!) === client,
    );
    return arrows[i];
  };
  const syn = flagged(0x02, true);
  const synAck = syn && flagged(0x12, false, syn.n);
  if (syn && synAck) {
    phases.push({ label: "TCP handshake", from: syn.n, to: synAck.n });
    rtt = synAck.t - syn.t;
  }
  let handshakeEnd = synAck?.n;
  const ch = byLabel(/ClientHello/, true);
  const sh = ch && byLabel(/ServerHello/, false, ch.n);
  const quic = ps.some((p) => has(p, "quic"));
  if (ch && sh) {
    const shPacket = at(sh.n);
    const v13 = shPacket?.protocol === "TLSv1.3" || quic;
    phases.push({
      label: quic ? "QUIC + TLS 1.3 handshake" : v13 ? "TLS 1.3 handshake" : "TLS handshake",
      from: ch.n,
      to: sh.n,
    });
    rtt ??= sh.t - ch.t;
    handshakeEnd = sh.n;
    if (!v13) {
      // TLS 1.2 needs a second round trip: the client's key exchange and Finished, then the server's Finished.
      const ccs = byLabel(/CCS/, false, sh.n);
      if (ccs) {
        phases.push({ label: "TLS 1.2: key exchange and Finished", from: sh.n, to: ccs.n });
        handshakeEnd = ccs.n;
      }
    }
  }
  // Measured by the handshake when it was captured, both ends being the capture point's; else estimated from ACKs.
  const rttFrom = rtt !== undefined && left === client ? "handshake" : undefined;
  if (rttFrom === undefined) rtt = rttFromAcks(ps, left);
  // The request: the client's first packet with payload once the server's handshake reply has arrived.
  const after = handshakeEnd ?? 0;
  const request = ps.find((p) => p.n > after && fromClient(p) && carries(p))?.n;
  const response = request
    ? ps.find((p) => p.n > request && !fromClient(p) && carries(p))?.n
    : undefined;
  const chapters = conversationChapters(
    ps,
    arrows,
    phases,
    request,
    fromClient,
    !first || !opening(first),
  );
  const reqArrow = arrows.find((x) => x.n === request);
  const resArrow = arrows.find((x) => x.n === response);
  let summary = `${ps.length} packets between ${endpointLabel(client)} and ${endpointLabel(server)}.`;
  if (reqArrow && rtt && phases.length) {
    const rounds = phases.length;
    summary = `The request leaves after ${rounds} round trip${rounds === 1 ? "" : "s"} (${phases.map((p) => p.label).join(", then ")}), at ${ms(reqArrow.t)}; RTT ${ms(rtt)}.`;
    if (resArrow)
      summary += ` The server's first bytes after it arrive at ${ms(resArrow.t)}, ${(resArrow.t / rtt).toFixed(1)} RTT in.`;
  }
  const role = (side: string) => (side === client ? "Client" : "Server");
  return {
    key,
    hostView: false,
    left: endpointLabel(left),
    right: endpointLabel(right),
    roles: [role(left), role(right)],
    arrows,
    chapters,
    omitted: capture.packets.length - ps.length,
    rtt,
    rttFrom: rtt === undefined ? undefined : (rttFrom ?? "acks"),
    phases,
    request,
    response,
    summary,
  };
}

/** What each stretch of a conversation is for, in a sentence a learner can hold on to. */
const SAYS = {
  tcp: "SYN, SYN-ACK, ACK: the two sides agree where their byte counts start. Nothing else can be sent until the SYN-ACK is back: one round trip.",
  tls13:
    "The ClientHello offers a key; the server answers with its own, then its certificate, already encrypted. One more round trip before the request.",
  tls12:
    "The hellos agree on a cipher and the server sends its certificate. TLS 1.2 needs a second round trip to finish.",
  tls12kx:
    "The client's key exchange and Finished, then the server's: TLS 1.2's second round trip.",
  quic: "QUIC sets up the connection and TLS 1.3 in the same packets: one round trip, then the request.",
  open: "The capture began after this connection was set up, so its handshake isn't here: these are its packets from then on.",
  request:
    "The request crosses the wire. Its ACK is back one round trip later, while the server works on the answer.",
  quicRequest:
    "The request crosses the wire, encrypted like everything after the handshake; the answer is a round trip away.",
  again:
    "The client asks again on the same connection: no new handshake, so it costs one round trip.",
  response: "The answer arrives segment by segment, and the client acknowledges as it goes.",
  more: "The rest of it, once the gap is filled.",
  exchanges:
    "The two sides go on taking turns on the same connection, each request a round trip from its answer.",
  oneWay: "Only one side sends data here; the other acknowledges it as it arrives.",
  loss: "A segment never arrived. The receiver repeats its last ACK; at the third duplicate the sender resends it at once, without waiting for a timeout.",
  timeout:
    "A segment went unacknowledged until the sender's retransmission timer ran out, so it was sent again: a stall of at least a round trip.",
  gap: "The sequence numbers jump: a segment before these never reached the capture point, lost on the way or dropped by the capture.",
  teardown: "Each side sends FIN and acknowledges the other's: the connection is closed.",
  reset:
    "RST: one side drops the connection at once, without the FIN goodbye. Anything still in flight is thrown away.",
  rest: "The conversation's packets, in capture order.",
};

const LOSS = new Set(["lost-segment", "dup-ack", "retransmission", "fast-retransmission"]);
/** At most this many request and response turns are told one by one; the rest are one chapter. */
const TURNS = 6;
/**
 * A conversation with at most this many losses tells each in a chapter of its own. One with more (a lossy link) would
 * be all losses and continuations: they stay flagged where they fall, and the chapters' figures count them.
 */
const LOSSES = 3;
/** Flagged packets this close together are one loss and its recovery. */
const NEAR = 10;

type Start = { i: number; title: string; what: string };

/**
 * A conversation's chapters: each handshake round trip (or, when the capture began mid-way, the connection already
 * open), the requests and responses in turns, each loss and its recovery, and the teardown, by FIN or RST. Each
 * starts where its first packet is and runs to the next one's start.
 */
function conversationChapters(
  ps: Packet[],
  arrows: Arrow[],
  phases: Phase[],
  request: number | undefined,
  fromClient: (p: Packet) => boolean,
  midStream: boolean,
): Chapter[] {
  const idx = (n: number | undefined) =>
    n === undefined ? -1 : arrows.findIndex((a) => a.n === n);
  const base: Start[] = [];
  phases.forEach((ph, k) => {
    const i = idx(ph.from) + (k > 0 && phases[k - 1]?.to === ph.from ? 1 : 0);
    const [title, what] = /QUIC/.test(ph.label)
      ? [ph.label, SAYS.quic]
      : /key exchange/.test(ph.label)
        ? ["TLS 1.2 key exchange", SAYS.tls12kx]
        : /TLS 1\.3/.test(ph.label)
          ? [ph.label, SAYS.tls13]
          : /TLS/.test(ph.label)
            ? [ph.label, SAYS.tls12]
            : [ph.label, SAYS.tcp];
    base.push({ i, title, what });
  });
  const quic = ps.some((p) => has(p, "quic"));
  // The end: the first FIN or RST (a reset ends it at once).
  const end = arrows.findIndex((_, i) => {
    const f = ps[i]?.tcp?.flags ?? 0;
    return i > 0 && (f & 0x01 || f & 0x04);
  });
  const reset = end >= 0 && ((ps[end]?.tcp?.flags ?? 0) & 0x04) !== 0;

  // Turns: from the request on, a run of packets carrying the application's bytes from one side, ACKs riding
  // along. A QUIC packet under 100 bytes is taken for an ACK. A turn just before the end is part of the goodbye.
  const req = idx(request);
  const turns: { i: number; client: boolean }[] = [];
  if (req >= 0) turns.push({ i: req, client: true });
  if (req >= 0)
    for (let i = req + 1; i < arrows.length && (end < 0 || i < end - 1); i++) {
      const p = ps[i]!;
      if (!carries(p) || (has(p, "quic") && p.wireLength < 100) || p.analysis.length) continue;
      const client = fromClient(p);
      if (turns.at(-1)?.client !== client) turns.push({ i, client });
    }
  const twoWay = turns.some((t) => t.client) && turns.some((t) => !t.client);
  let asked = 0;
  let answered = 0;
  turns.forEach((t, k) => {
    if (k === 2 * TURNS && turns.length > 2 * TURNS + 1) {
      base.push({ i: t.i, title: "More exchanges", what: SAYS.exchanges });
      return;
    }
    if (k > 2 * TURNS) return;
    if (!twoWay) {
      if (k === 0) base.push({ i: t.i, title: "Data", what: SAYS.oneWay });
      return;
    }
    const n = t.client ? ++asked : ++answered;
    const title = `${t.client ? "Request" : "Response"}${n > 1 ? ` ${n}` : ""}`;
    const what = t.client
      ? n > 1
        ? SAYS.again
        : quic
          ? SAYS.quicRequest
          : SAYS.request
      : SAYS.response;
    base.push({ i: t.i, title, what });
  });
  if (end > 0)
    base.push({
      i: end,
      title: reset ? "Reset" : "Teardown",
      what: reset ? SAYS.reset : SAYS.teardown,
    });
  // Joined mid-way, it says so first, whatever the first packets are.
  if (midStream) base.unshift({ i: 0, title: "Already open", what: SAYS.open });
  const first = { title: "Conversation", what: SAYS.rest };
  const chapters = chaptersFrom(base, arrows.length, first);

  // Each loss and its recovery, cut out of the chapter it happened in, which carries on after it.
  const flagged = arrows.flatMap((_, i) =>
    ps[i]?.analysis.some((a) => LOSS.has(a.kind)) ? [i] : [],
  );
  // An event runs from the first sign of a loss to its resend; signs after that start the next one, unless they
  // follow straight on (a run of resends, or the duplicate ACKs right behind them).
  const resent = (i: number) => {
    const p = ps[i];
    return !!p && isRetransmission(p);
  };
  const events: { from: number; to: number; done: boolean }[] = [];
  for (const i of flagged) {
    const last = events.at(-1);
    if (last && i - last.to <= (last.done ? 2 : NEAR)) last.to = i;
    else events.push({ from: i, to: i, done: false });
    const open = events.at(-1)!;
    if (resent(i)) open.done = true;
  }
  if (events.length > LOSSES) return chapters;
  const losses: Start[] = [];
  const inside: [number, number][] = [];
  for (const e of events) {
    const kinds = new Set(ps.slice(e.from, e.to + 1).flatMap((p) => p.analysis.map((a) => a.kind)));
    // The ACK that answers the resend belongs to the recovery.
    let to = e.to;
    if (to + 1 < arrows.length && to + 1 !== end && !ps[to + 1]?.tcp?.len) to++;
    const [title, what] = kinds.has("fast-retransmission")
      ? ["Loss and recovery", SAYS.loss]
      : kinds.has("retransmission")
        ? ["Timeout and resend", SAYS.timeout]
        : ["Gap in the capture", SAYS.gap];
    losses.push({ i: e.from, title, what });
    inside.push([e.from, to]);
    // The chapter it cut into carries on after it: "continued" when its start was shown, else under its own name.
    const outer = chapters.find((c) => to + 1 >= c.from && to + 1 <= c.to);
    if (outer && outer.from !== to + 1 && outer.from <= e.from)
      losses.push({
        i: to + 1,
        title: outer.from < e.from ? `${outer.title}, continued` : outer.title,
        what: outer.title.startsWith("Response") ? SAYS.more : outer.what,
      });
  }
  // A loss wins over a chapter starting where it does, and no chapter starts inside one.
  const kept = chapters
    .filter((c) => !inside.some(([a, b]) => c.from > a && c.from <= b))
    .map((c) => ({ i: c.from, title: c.title, what: c.what }));
  return chaptersFrom([...losses, ...kept], arrows.length, first);
}

/** Chapters from their starts: in order, one per start, the first from the first arrow. */
function chaptersFrom(
  starts: { i: number; title: string; what: string }[],
  count: number,
  first: { title: string; what: string },
): Chapter[] {
  const sorted = starts
    .filter((s) => s.i >= 0 && s.i < count)
    .sort((a, b) => a.i - b.i)
    .filter((s, k, all) => k === 0 || s.i > (all[k - 1]?.i ?? -1));
  if (!sorted.length || (sorted[0]?.i ?? 0) > 0) sorted.unshift({ i: 0, ...first });
  return sorted.map((s, k) => ({
    title: s.title,
    what: s.what,
    from: s.i,
    to: (sorted[k + 1]?.i ?? count) - 1,
  }));
}

/** A host's own traffic, by what it is doing: the protocol's exchange, named for what it is for. */
function topicOf(p: Packet, tracing: boolean): { title: string; what: string } {
  if (has(p, "dhcp"))
    return {
      title: "DHCP · getting an address",
      what: "Discover, Offer, Request, ACK: the router lends this host an address, and says for how long.",
    };
  if (has(p, "arp"))
    return {
      title: "ARP · finding a neighbour",
      what: "Who has this address? Its owner answers with its hardware (MAC) address, so frames can reach it.",
    };
  if (has(p, "icmpv6"))
    return {
      title: "IPv6 · neighbour discovery",
      what: "Routers and neighbours announce themselves, so the host can set up IPv6 and find who is next to it.",
    };
  if (has(p, "dns"))
    return {
      title: "DNS · looking up names",
      what: "Each question goes to the resolver; how far below it its answer lands is how long the answer took.",
    };
  if (tracing && (p.info.includes("traceroute") || has(p, "icmp")))
    return {
      title: "Traceroute · mapping the path",
      what: "Probes with a rising TTL: each router where one runs out says so, revealing the path hop by hop, and the destination answers the last.",
    };
  if (has(p, "icmp"))
    return {
      title: "Ping · echo and reply",
      what: "An echo request and its reply: one round trip, measured.",
    };
  return { title: p.protocol, what: `${p.protocol} packets to and from this host.` };
}

/** A host's chapters: runs of packets on the same topic. */
function hostChapters(ps: Packet[]): Chapter[] {
  const tracing = ps.some((p) => p.info.includes("traceroute"));
  const starts: { i: number; title: string; what: string }[] = [];
  ps.forEach((p, i) => {
    const topic = topicOf(p, tracing);
    if (starts.at(-1)?.title !== topic.title) starts.push({ i, ...topic });
  });
  // A busy host's traffic interleaves so much that its topics would be a chapter every few packets: one chapter.
  if (starts.length > Math.max(8, ps.length / 6))
    return chaptersFrom([], ps.length, {
      title: "This host's traffic",
      what: "Everything to and from this host, in capture order: pick a conversation above to see one on its own.",
    });
  return chaptersFrom(starts, ps.length, { title: "Traffic", what: SAYS.rest });
}

/**
 * Carries the application's bytes. TLS 1.3's client Finished travels with the middlebox CCS, so the record after it
 * is the request; in QUIC the request is the first short-header (1-RTT) packet.
 */
function carries(p: Packet): boolean {
  if (has(p, "quic")) return p.info.includes("Protected Payload");
  if (has(p, "tls"))
    return p.info.includes("Application Data") && !p.info.includes("Change Cipher Spec");
  return has(p, "http") || has(p, "data");
}

function hostView(capture: Capture): LadderModel {
  const host = captureHost(capture.packets);
  const ps = capture.packets.filter((p) => {
    const eth = p.headers.find((h) => h.proto === "eth")?.value;
    if (host.mac && eth) return eth.includes(host.mac) || /→ (ff:ff|33:33|01:00:5e)/.test(eth);
    return host.ip !== undefined && (p.flow?.src === host.ip || p.flow?.dst === host.ip);
  });
  const t0 = ps[0]?.rel ?? 0;
  const arrows: Arrow[] = ps.map((p) => {
    const eth = p.headers.find((h) => h.proto === "eth")?.value ?? "";
    const out = host.mac ? eth.startsWith(host.mac) : p.flow?.src === host.ip;
    return {
      n: p.n,
      out,
      t: p.rel - t0,
      label: arrowLabel(p),
      peer: out ? p.dst : p.src,
      encrypted: isEncrypted(p),
      flagged: p.analysis.length > 0,
    };
  });
  // Named by the address the host sends from most (the one DHCP gave it, on a capture of it joining).
  const me = host.ip;
  return {
    key: HOST,
    hostView: true,
    left: me ?? host.mac ?? "This host",
    right: "The network",
    roles: ["This host", "Network"],
    arrows,
    chapters: hostChapters(ps),
    omitted: capture.packets.length - ps.length,
    phases: [],
    summary: `${ps.length} packets to and from ${me ?? "this host"}. Each answer's distance below its question is the time it took.`,
  };
}

/** Round trips on some paths people know, for scale. */
const PATHS: [string, number][] = [
  ["4G", 0.06],
  ["a transatlantic link", 0.09],
  ["geostationary satellite", 0.6],
];

const ms = (s: number) => `${Math.round(s * 1000)} ms`;
const trips = (n: number) => `${n} round trip${n === 1 ? "" : "s"}`;

/** What two ladders say side by side: how many round trips each takes before its request, and what that costs. */
export function compareLadders(
  a: { title: string; model: LadderModel },
  b: { title: string; model: LadderModel },
): string | undefined {
  const ra = a.model.request !== undefined ? a.model.phases.length : undefined;
  const rb = b.model.request !== undefined ? b.model.phases.length : undefined;
  if (ra === undefined || rb === undefined) return undefined;
  if (ra === rb) return `Both send their request after ${trips(ra)}.`;
  const [slow, fast] = ra > rb ? [a, b] : [b, a];
  const saved = Math.abs(ra - rb);
  const rtt = fast.model.rtt ?? slow.model.rtt ?? 0;
  return `${fast.title} sends its request after ${trips(Math.min(ra, rb))}; ${slow.title} after ${Math.max(ra, rb)}. ${saved === 1 ? "One round trip" : `${saved} round trips`} saved before the first byte of HTTP: ${ms(saved * rtt)} on this ${ms(rtt)} path, ${PATHS.map(([name, r]) => `${ms(saved * r)} on ${name}`).join(", ")}. QUIC folds the transport and TLS handshakes into one; TCP must finish its own before TLS can start.`;
}
