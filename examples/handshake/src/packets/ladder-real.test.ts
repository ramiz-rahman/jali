/**
 * The ladder on traffic as real captures have it, built by hand: a connection joined mid-way, a lossy link, a reset,
 * and a capture with several conversations to choose from.
 */
import { HOST, conversationOf, conversationsOf, defaultConversation, ladderOf } from "./ladder";
import type { AnalysisKind, Capture, Packet, ProtoId } from "./types";

const ACK = 0x10;
const PSH = 0x08;
const SYN = 0x02;
const RST = 0x04;

const CLIENT = "192.168.1.23";
const SERVER = "203.0.113.7";

interface Spec {
  /** Seconds into the capture. */
  t: number;
  /** From the client (port 50000) to the server (port 443), or back. */
  out: boolean;
  flags?: number;
  seq?: number;
  ack?: number;
  len?: number;
  stream?: number;
  flags2?: AnalysisKind[];
}

/** A TCP segment, with just what the ladder reads. */
function segment(n: number, s: Spec): Packet {
  const [src, sport, dst, dport] = s.out
    ? [CLIENT, 50000, SERVER, 443]
    : [SERVER, 443, CLIENT, 50000];
  const len = s.len ?? 0;
  const flags = s.flags ?? ACK;
  const protos = new Set<ProtoId>(["eth", "ip", "tcp", ...(len ? (["data"] as const) : [])]);
  return {
    n,
    time: 1_700_000_000 + s.t,
    rel: s.t,
    data: new Uint8Array(),
    wireLength: 66 + len,
    linkType: 1,
    headers: [],
    src,
    dst,
    protocol: len ? "Data" : "TCP",
    info: `${sport} → ${dport} [${flags & SYN ? "SYN" : flags & RST ? "RST" : "ACK"}] Len=${len}`,
    protos,
    flow: { src, dst, transport: "tcp", sport, dport },
    stream: { transport: "tcp", index: s.stream ?? 0 },
    tcp: { seq: s.seq ?? 0, ack: s.ack ?? 0, len, flags },
    analysis: (s.flags2 ?? []).map((kind) => ({ kind, label: `TCP ${kind}`, why: "" })),
  };
}

const capture = (specs: Spec[]): Capture =>
  ({
    id: "file-test",
    title: "Test",
    summary: "",
    madeUp: false,
    packets: specs.map((s, i) => segment(i + 1, s)),
  }) as unknown as Capture;

/** Data from the client, each acknowledged by the server `rtt` later; `losses` of the exchanges flagged. */
function midStream(rounds: number, rtt: number, lossy: number[] = []): Spec[] {
  const out: Spec[] = [];
  for (let k = 0; k < rounds; k++) {
    const t = k * 0.5;
    const flags2: AnalysisKind[] | undefined = lossy.includes(k) ? ["retransmission"] : undefined;
    out.push({ t, out: true, flags: PSH | ACK, seq: 1 + k * 100, len: 100, flags2 });
    out.push({ t: t + rtt, out: false, ack: 1 + (k + 1) * 100 });
  }
  return out;
}

describe("the ladder on real captures", () => {
  it("starts a connection joined mid-way with what it is, and estimates its round trip from ACKs", () => {
    const m = ladderOf(capture(midStream(6, 0.042)));
    expect(m.chapters[0]?.title).toBe("Already open");
    expect(m.rttFrom).toBe("acks");
    expect(m.rtt).toBeCloseTo(0.042, 4);
    expect(m.phases).toEqual([]);
    // The capture point's side, the client here, is on the left.
    expect(m.roles).toEqual(["Client", "Server"]);
    expect(m.arrows[0]?.out).toBe(true);
    expect(m.arrows[0]?.label).toBe("Data");
  });

  it("gives a few losses chapters of their own, and leaves a lossy link's flagged where they fall", () => {
    const few = ladderOf(capture(midStream(40, 0.03, [12, 30])));
    expect(few.chapters.filter((c) => c.title === "Timeout and resend")).toHaveLength(2);
    const many = ladderOf(capture(midStream(40, 0.03, [3, 9, 15, 21, 27, 33])));
    expect(many.chapters.some((c) => c.title === "Timeout and resend")).toBe(false);
    expect(many.arrows.filter((a) => a.flagged)).toHaveLength(6);
  });

  it("ends a reset connection with a Reset chapter", () => {
    const specs = midStream(3, 0.02);
    specs.push({ t: 2, out: false, flags: RST | ACK });
    const m = ladderOf(capture(specs));
    expect(m.chapters.at(-1)?.title).toBe("Reset");
  });

  it("offers the conversations with a handshake first, follows a packet to its own, and starts on the best", () => {
    const opened: Spec[] = [
      { t: 0, out: true, flags: SYN, stream: 1 },
      { t: 0.02, out: false, flags: SYN | ACK, stream: 1 },
      { t: 0.021, out: true, stream: 1 },
    ];
    const c = capture([...midStream(4, 0.02), ...opened.map((s) => ({ ...s, t: s.t + 3 }))]);
    const list = conversationsOf(c);
    expect(list.map((x) => [x.key, x.handshake])).toEqual([
      ["tcp:1", true],
      ["tcp:0", false],
      [HOST, false],
    ]);
    expect(defaultConversation(c)).toBe("tcp:1");
    expect(conversationOf(c, 1)).toBe("tcp:0");
    expect(ladderOf(c, "tcp:1").rttFrom).toBe("handshake");
    expect(ladderOf(c, HOST).hostView).toBe(true);
  });
});
