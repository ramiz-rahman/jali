/**
 * Lesson 5: TCP, following one generated connection from SYN to teardown, then the same machinery live on the
 * reader's own connection (cwnd and retransmissions from Cloudflare's server-side stats).
 */
import type { Lesson } from "../types";

export const tcp: Lesson = {
  id: "tcp",
  title: "TCP: handshakes, windows, loss, teardown",
  promise:
    "Read a live TCP stream like a wire analyst: sequence math, sliding windows, drops, and recovery.",
  minutes: 20,
  steps: [
    {
      title: "Building a clean stream over unreliable IP",
      body: [
        "IP doesn’t care if your packets make it—they drop, duplicate, or show up scrambled. [[tcp|TCP]] is the workhorse that turns that best-effort mess into an ordered, reliable byte stream using three tools: **sequence numbers** (every byte gets a number so the receiver can reassemble streams and spot holes), **acknowledgments** (cumulative receipts saying what arrived), and **windows** (two throttles capping bytes in flight—one from the receiver’s buffer, one from the network).",
        "Look at the Ladder tab beside this lesson. I lined up one synthetic HTTP/1.1 connection carrying every move we’re about to dissect: handshake, data, duplicate ACKs, retransmission, a window update, and teardown. Time runs down, and every arrow is a packet on the wire.",
      ],
      show: { kind: "ladder", params: { capture: "tcp-lifecycle" } },
    },
    {
      title: "SYN: the opening shot",
      body: [
        "Your client opens with **SYN** set (plus ECE and CWR if it wants [[ecn|ECN]]) and stamps in its [[isn|initial sequence number]]. That ISN never starts at zero; your OS hashes the connection’s IPs, ports, and a clock with a secret key (RFC 6528) so an off-path attacker can’t blind-guess sequence numbers and hijack your stream.",
        "This opening packet is your only shot to negotiate options: **MSS** (kind 2), **window scale** (kind 3), **SACK-permitted** (kind 4), and **timestamps** (kind 8). Window scale, SACK, and timestamps need both sides to agree—if the SYN-ACK leaves one out, it stays off for the whole session. MSS is one-way; you’re just telling the peer the biggest chunk you can take.",
        "Tools like Wireshark show sequence numbers *relative* to the ISN starting at 0 so humans can read them, while on the raw wire it’s 32 random-looking bits. One detail to keep straight: a SYN consumes one sequence number of its own even with zero payload (only TCP Fast Open carries data in a SYN), and FIN does the exact same thing.",
      ],
      show: { capture: "tcp-lifecycle", mark: "syn" },
    },
    {
      title: "SYN-ACK: the server answers back",
      body: [
        "The server fires back with SYN and ACK lit. It puts its own ISN into the sequence field and sets ack to `client ISN + 1`—“got your SYN, send byte one next.” See that `+1`? That’s the phantom byte your SYN burned.",
        "Under a SYN flood, holding memory for thousands of half-open handshakes can starve a server’s RAM fast. Many stacks dodge that with **SYN cookies**, baking the handshake state straight into the server’s ISN and allocating zero memory until the client’s ACK returns echoing it.",
        "Compare the server’s options against the client’s SYN. MSS doesn’t have to match both ways, since each host speaks for its own receiving link.",
      ],
      show: { capture: "tcp-lifecycle", mark: "syn-ack" },
    },
    {
      title: "ACK and first data: already one round trip deep",
      body: [
        "The client fires back an ACK (`ack = server ISN + 1`), sealing the handshake. Technically it can piggyback data right there, though in practice stacks send the request in the next packet microseconds later. Either way, **one full round trip is already gone before your first byte of HTTP leaves your machine**—the exact tax TLS 1.3 and QUIC were built to shave down.",
        "Click the request packet. Its sequence number is `client ISN + 1` (relative: 1), and its length is the HTTP request size. The server’s ACK comes back as `seq + length`. Remember that TCP ACKs are *cumulative*: they always name the next byte expected, never the last byte received.",
      ],
      show: { capture: "tcp-lifecycle", mark: "request" },
    },
    {
      title: "Flow control: the receive window",
      body: [
        "Every TCP segment stamps a [[window|receive window]]—how many more unacknowledged bytes the receiver’s socket buffer can accept. If the receiving app stops reading from its socket, the buffer fills, the window shrinks toward zero, and the sender hits the brakes. That’s flow control.",
        "Raw 16-bit windows cap at 65,535 bytes, which chokes any fast pipe. Peak speed is `window / RTT`: 64 KB over a 20 ms link tops out at 3.3 MB/s (**~26 Mbit/s**), even on gigabit fiber. [[window-scaling]] (agreed in the SYN, never mid-stream) multiplies that field by `2^n` up to `n = 14`, raising the ceiling to about 1 GiB. To keep a pipe full, your window has to match the [[bdp]]: `1 Gbit/s × 20 ms = 2.5 MB`.",
        "A window update is just a bare ACK announcing fresh room once the app catches up. Spot `TCP ZeroWindow` all over a capture? The receiving app is stalling, not the wire.",
      ],
      show: { capture: "tcp-lifecycle", mark: "window-update" },
    },
    {
      title: "Loss, part 1: duplicate ACKs and fast retransmit",
      body: [
        "Say segment 3 out of 6 drops mid-flight while 4, 5, and 6 arrive out of order. Because ACKs are cumulative, the receiver can’t move its ack pointer past the hole, so every arrival fires the *exact same* ACK again: a [[dup-ack|duplicate ACK]]. Three dup ACKs in a row tell the sender this is real loss, not reordering, so it resends segment 3 on the spot without waiting for a timer: [[fast-retransmit]] (RFC 5681).",
        "When both sides negotiated [[sack]] in the SYN, those dup ACKs also report what *did* land (“missing 3, already holding 4–6”). The sender patches the exact hole instead of re-sending 4–6 unnecessarily. Without SACK, TCP can only heal one gap per round trip.",
        "Fast retransmit barely stings: the sender trims its congestion window roughly in half and keeps moving. One drop mid-transfer costs about an extra RTT, not a timeout.",
      ],
      show: { capture: "tcp-lifecycle", mark: "dup-ack" },
    },
    {
      title: "Loss, part 2: the retransmission timeout",
      body: [
        "Fast retransmit only works when later packets keep arriving to trigger dup ACKs. Lose the *tail* of a burst and silence hits the wire, leaving classic TCP with nothing but its timer: the [[rto]]. Computed from smoothed RTT and jitter (RFC 6298: `SRTT + max(G, 4·RTTVAR)`), it sits at a 1-second spec floor (200 ms on Linux) and **doubles on every miss**. Worse, TCP reads a timeout as heavy congestion, slamming the congestion window down to one segment and restarting slow start.",
        "That’s why small API calls feel packet loss way harder than big downloads. Drop a packet mid-file and recovery takes one RTT; drop the last packet of a short response and you eat a 200 ms to 1 s freeze. Tail Loss Probe and RACK (RFC 8985) exist specifically to kill that dead air.",
      ],
      show: { capture: "tcp-lifecycle", mark: "retransmission" },
    },
    {
      title: "Congestion control: feeling for the ceiling",
      body: [
        "A sender caps bytes in flight at the smaller of **[[cwnd]]** and the receive window. `cwnd` usually starts at 10 segments (RFC 6928, ~14.6 KB). Blind to the pipe ahead, TCP probes. During [[slow-start]], `cwnd` grows by every acknowledged byte—roughly doubling each RTT—until it hits loss or [[ssthresh]]. After that, congestion avoidance climbs carefully (Reno adds ~1 segment per RTT; CUBIC rides a cubic curve), and loss cuts it back (Reno halves; CUBIC trims to 70%).",
        "Slow start is why a brand-new connection feels sluggish even on gigabit fiber: climbing from 14.6 KB to 2.5 MB takes ~8 doublings, or 8 full round trips. Over a 100 ms cross-ocean link that’s nearly a full second of ramp-up, which is why short transfers live and die by latency, not bandwidth.",
        "The Connection pane lets you watch this live on your own link. It downloads from Cloudflare’s speed endpoint over HTTPS, logs which HTTP version your browser chose, and displays Cloudflare’s server-side stats: RTT, congestion window, and retransmits (pure TCP numbers whenever you’re on HTTP/1.1 or HTTP/2).",
      ],
      show: { kind: "connection", params: {} },
      tryIt: {
        body: [
          "Run the Connection test and watch `cwnd` climb against retransmits. On clean wired Ethernet, retransmits hug zero; on busy Wi-Fi or a maxed uplink, watch them spike. Re-run it while somebody else streams video and compare.",
        ],
        open: { kind: "connection", params: {} },
      },
    },
    {
      title: "CUBIC and BBR: two answers to “how fast?”",
      body: [
        "[[cubic|CUBIC]] (RFC 9438; default on Linux, Windows, and Apple stacks) is loss-based. It pushes harder until a router buffer overflows and drops a packet, backs off to 70%, then climbs back along a cubic curve—cautious near the old peak, aggressive past it. Its flaw is built right in: to find the ceiling, CUBIC *has* to stuff the bottleneck buffer full. That’s the engine driving [[bufferbloat]], coming up next.",
        "[[bbr|BBR]] (Google, 2016) takes a different tack. Instead of waiting for drops, it models the pipe, estimating bottleneck bandwidth and minimum RTT, pacing right around one [[bdp]] in flight, and probing occasionally for extra room. On clean paths it keeps queues short and shrugs off random wireless loss, which helps hugely on mobile and long-haul links. Version 1 bullied competing CUBIC flows at shared bottlenecks; newer versions dialed that back.",
        "Keep straight which side runs the algorithm: the *sender*. On a download, the remote server picks CUBIC or BBR; your machine only controls what you upload.",
      ],
    },
    {
      title: "Teardown and TIME_WAIT",
      body: [
        "TCP closes one lane at a time. One side sends [[fin|FIN]] (“I’m done talking”); the peer ACKs it, drains whatever it’s sending, then fires its own FIN and gets an ACK—four packets total, or three when ACK and FIN merge. Spot the FIN and last ACK on the Ladder. Want out immediately? `RST` aborts with no handshake and drops state on the spot.",
        "Whichever side closed first lingers in [[time-wait|TIME_WAIT]] for twice the maximum segment lifetime by spec, and a fixed 60 seconds on Linux. Two reasons: if your final ACK got lost, you’re still awake to ACK the peer’s retransmitted FIN; and any stray old duplicates die off before that 4-tuple gets reused.",
        "Watch out for this in production: hammer one server with thousands of short-lived sockets and your client runs out of ephemeral ports here. Linux gives you ~28,000 by default (`32768–60999`), which at a 60-second `TIME_WAIT` hits the wall around 470 new connections a second to one target. Fix it with connection reuse (keep-alive, pooling, HTTP/2), not by mangling kernel timers.",
      ],
      show: { capture: "tcp-lifecycle", mark: "last-ack" },
    },
  ],
  check: [
    {
      q: "A client starts with ISN 1000, sends a SYN, then sends a 200-byte request. What sequence number is on the request, and what ACK comes back?",
      a: [
        "The SYN uses sequence 1000 and consumes one phantom number, so the request starts at **1001** (relative: 1). The server replies with ACK **1201** (`1001 + 200`), the next byte it expects.",
      ],
    },
    {
      q: "You’ve got a 50 ms RTT link with TCP window scaling turned off. What’s your hard throughput ceiling?",
      a: [
        "`65,535 bytes / 0.05 s` ≈ 1.31 MB/s, roughly **10.5 Mbit/s**, no matter how fast the pipe is.",
      ],
    },
    {
      q: "When does TCP heal a drop in about one RTT, and when do you eat a multi-hundred-millisecond stall?",
      a: [
        "When later segments follow behind the drop, they trigger duplicate ACKs and fast retransmit patches the hole in roughly one RTT. Lose the tail packet of a burst and nothing follows to trigger dup ACKs, so classic TCP waits out the RTO (200 ms to 1 s) and collapses `cwnd`. Tail Loss Probe (RFC 8985) shortens this on modern stacks.",
      ],
    },
    {
      q: "Why does a big download on a fresh connection crawl for its first second even on gigabit fiber?",
      a: [
        "Slow start: `cwnd` opens around 10 segments (~14.6 KB) and doubles once per RTT, so reaching one BDP takes `log₂(BDP / 14.6 KB)` round trips.",
      ],
    },
  ],
};
