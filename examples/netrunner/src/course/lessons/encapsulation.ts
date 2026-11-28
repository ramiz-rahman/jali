/**
 * Lesson 1: what each layer adds to a packet, and the arithmetic that falls out of it (MTU, MSS, overhead).
 * It is first because every later lesson reads headers.
 */
import type { Lesson } from "../types";

export const encapsulation: Lesson = {
  id: "encapsulation",
  title: "Encapsulation and MTU math",
  promise: "Strip any packet down to raw headers and work out what actually fits on the wire.",
  minutes: 14,
  steps: [
    {
      title: "Seven layers on paper, four on the wire",
      body: [
        "Hey punk—so you wanna learn how to run the net? Good. Then we’re starting where every rookie tries to skip: the basics.",
        "Every school and cert mill drills you on the [[osi-model]]—seven tidy layers: physical, data link, network, transport, session, presentation, application. Neat diagram. A standards committee drew it on paper, and meanwhile the crew actually wiring the planet shipped the four-layer [[tcp-ip-model]] from RFC 1122 instead: **link, internet, transport, application**.",
        "Pull live traffic off the wire and OSI cracks immediately. Nothing out here runs a standalone “session” or “presentation” layer. TLS handles both jobs and sits crammed between TCP and HTTP. Ethernet and Wi-Fi each cover layers 1 and 2 by themselves, and QUIC packs its own crypto straight into the transport.",
        "So why am I even bringing OSI up? Because the numbering stuck. When another runner says “layer 2,” they mean Ethernet or Wi-Fi frames. “Layer 3” is IP, “layer 4” is TCP or UDP, and “layer 7” is whatever app is talking on top.",
        "Look at the Layers tab beside this lesson. I grabbed one real HTTP request and lined both models up against it. Every colored band is a single header or payload sitting inside that packet.",
      ],
      show: { capture: "tcp-lifecycle", mark: "request" },
    },
    {
      title: "Encapsulation: envelopes all the way down",
      body: [
        "When your browser fires off an HTTP request, it doesn’t just toss raw text onto the cable. It hands bytes down the stack, and every layer wraps them in its own header before passing them lower.",
        "TCP puts a header on the front—now we call it a *segment*. IP wraps that with routing orders—now it’s a *packet*. Your network card adds a link header and a trailer so it can ride copper or radio—now it’s a *frame*. At the far end, the receiver peels those shells off in reverse. Each layer reads its own envelope and leaves the rest untouched.",
        "Switch over to the Bytes tab and look at the hex. First 14 bytes are Ethernet. Next 20 are IP. Next 20 or more are TCP. Everything after that is your HTTP request. Only the [[frame]] gets a trailer: a 4-byte CRC checksum your network card checks in hardware and strips off before capture tools ever see it.",
      ],
      show: { capture: "tcp-lifecycle", mark: "request" },
    },
    {
      title: "Ethernet: 14 bytes you see, 24 you don’t",
      body: [
        "Ethernet keeps its header tight: 6 bytes for the destination [[mac-address]], 6 for the source MAC, and 2 for the EtherType. Fourteen bytes flat. That EtherType tells your card what’s packed inside—`0x0800` for IPv4, `0x86DD` for IPv6, `0x0806` for [[arp]], or `0x8100` for a [[vlan]] tag.",
        "What actually hits the copper is bigger than what shows up in your capture, though. Every frame rides with a 7-byte preamble, a 1-byte start delimiter, that 4-byte FCS trailer, and a 12-byte inter-frame gap. So a maxed-out 1500-byte payload turns into a 1518-byte frame burning **1538 bytes of line time**.",
        "Run the numbers: `1460 / 1538 ≈ 94.9%`. Ever wonder why a spotless gigabit line tops out near 940 Mbit/s? That’s why. Framing overhead takes its cut on every single frame.",
        "One thing you never want to mix up: MAC addresses only live for one hop. Every router along the route rips the Ethernet header off, trashes it, and builds a new one for the next link. Only the IP header survives the run.",
      ],
      show: { capture: "tcp-lifecycle", mark: "syn" },
    },
    {
      title: "The IP header: 20 bytes of marching orders",
      body: [
        "An IPv4 header is 20 bytes. The spec technically lets options stretch it up to 60, which is why the IHL field counts 32-bit words—in live captures you’ll almost always see `IHL = 5`.",
        "When you’re reading IPv4 hex, lock onto five things: source and destination IP, **TTL** (every router ticks it down by 1, and at zero the packet dies), the protocol number (`6` TCP, `17` UDP, `1` ICMP), total length, and the **DF** flag alongside the ID and offset fields for [[fragmentation]]. Because every router decrements TTL, every router has to recompute the IPv4 header checksum on the way through.",
        "IPv6 doubles the header to a fixed 40 bytes to hold 128-bit addresses, yet actually makes routers work less. No header checksum, because link and transport layers already catch bit flips. No router fragmentation fields—that moved into an optional extension header only the sender can add. Even TTL got renamed hop limit. Fewer fields to touch means faster silicon.",
      ],
      show: { capture: "tcp-lifecycle", mark: "syn-ack" },
    },
    {
      title: "The TCP header: 20 bytes on paper, 32 on the wire",
      body: [
        "Bare TCP takes 20 bytes: source and destination ports (2 each), sequence and ack numbers (4 each), data offset and flags (2), receive window (2), checksum (2), and urgent pointer (2). That 4-bit data offset counts 32-bit words, leaving room for up to 40 bytes of options.",
        "In the real world, TCP almost never runs bare. Crack open a SYN and you’ll find ~20 bytes of options tacked on: MSS, SACK-permitted, timestamps, and window scale. Once the connection gets rolling, most segments keep 12 bytes of timestamps riding along, pushing the everyday TCP header to **32 bytes**. Remember that 32—it’s why a 1500-byte Ethernet link usually hauls 1448 bytes of app data per packet instead of 1460.",
        "Expand the SYN in the dissection tree beside this lesson and check those options yourself. Compare that to UDP: 8 flat bytes for ports, length, and checksum. Nothing else.",
      ],
      show: { capture: "tcp-lifecycle", mark: "syn" },
    },
    {
      title: "MTU and MSS: where 1460 comes from",
      body: [
        "The [[mtu]] is the biggest IP packet a link will carry in one piece. On Ethernet that ceiling is **1500 bytes**, measured from the first byte of IP—Ethernet’s 14-byte header and 4-byte trailer sit outside it. The [[mss]] is the biggest slice of raw *TCP payload* a machine will accept, declared right in its SYN.",
        "```\nMSS = MTU − IP header − TCP header\n    = 1500 − 20 − 20 = 1460   (IPv4)\n    = 1500 − 40 − 20 = 1440   (IPv6)\n```",
        "One catch with that 1460: the MSS option ignores extra TCP options. Turn on 12-byte timestamps—and almost every modern stack does—and RFC 6691 tells your machine to shave those off the payload too, turning 1460 into 1448 on the wire. Each side works out its own MSS from its own interface MTU, announces it in the SYN, and nobody sends bigger than the peer asked for. Simple deal: you don’t build a packet the other end’s first hop can’t swallow.",
        "UDP? Different story. No handshake, no negotiation, no guardrails. Write an app on UDP and you do the size math yourself, or your datagrams get chopped up mid-flight. That’s why DNS stuck to a tiny 512-byte cap for decades, and why the 2020 DNS Flag Day settled on 1232 bytes of EDNS payload. Check the numbers: `1280 − 40 − 8 = 1232`—just small enough to clear IPv6’s minimum MTU in one piece.",
      ],
      show: { capture: "tcp-lifecycle", mark: "syn-ack" },
      tryIt: {
        body: [
          "Test your real path MTU right now. Fire a don’t-fragment ping carrying 1472 bytes of data—add 8 for ICMP and 20 for IP, and you’re pushing an exact 1500-byte packet down the line.",
        ],
        commands: {
          macos: "ping -D -s 1472 1.1.1.1",
          linux: "ping -M do -s 1472 1.1.1.1",
          windows: "ping -f -l 1472 1.1.1.1",
        },
        result: [
          "**Replies come back:** your path carries a full 1500.",
          "**It fails, while 1400 answers:** a hop along your route—or your own interface—is tighter than 1500. Drop the size until replies return, then add 28 for your true path MTU.",
        ],
        open: { kind: "connection", params: {} },
      },
    },
    {
      title: "Tunnel tax: every wrapper takes a cut",
      body: [
        "Wrap your packets in a VPN, VLAN, or ISP tunnel and your payload budget shrinks byte for byte. Know the usual cuts and you’ll spot half the mystery hangs on the grid:",
        "- **IPv6**: 40-byte header drops MSS to 1440. Every link must carry at least 1280 bytes, and routers never fragment.\n- **802.1Q [[vlan]]**: +4-byte tag stretches the frame to 1522 bytes; MTU stays 1500 as long as every switch plays nice.\n- **[[pppoe]]** (DSL and plenty of fiber ISPs): +8 bytes of framing knocks MTU down to 1492 and IPv4 MSS to 1452. RFC 4638 lets some ISPs restore 1500 with baby-jumbo frames.\n- **WireGuard**: 32 header + 8 UDP + 20 or 40 IP eats 60 to 80 bytes, so it defaults to a 1420 MTU that clears IPv6 cleanly.\n- **Jumbo frames**: 9000-byte MTU on a LAN where every single switch and NIC opts in; forget one device at 1500 and big transfers stall out silently.\n- **Wi-Fi**: 802.11 frames can haul 2304 bytes, but access points bridge to Ethernet and clamp straight back to 1500.",
        "When MTU breaks, don’t expect a clean error message. Tiny packets like DNS, TCP SYNs, ACKs, and early TLS slip right through while full-size packets disappear into dead air. Site connects, then hangs mid-page? Bet on a path MTU black hole.",
      ],
    },
    {
      title: "What routers rewrite, and why big packets vanish",
      body: [
        "Follow a frame through one router. It pulls the frame off the wire, strips the link header, reads the destination IP, drops TTL by 1, recalculates the IPv4 checksum, picks the next hop, and builds a fresh Ethernet header with new MACs. Source and destination IPs stay untouched unless the box runs [[nat]], which rewrites addresses and ports too and fixes the checksums.",
        "Hit a link whose MTU is too tight and an IPv4 router can chop the packet up—unless the sender set DF. TCP sets DF on almost everything, forcing the router to drop the packet and shoot back an ICMP “fragmentation needed” error: [[pmtud]]. IPv6 only works this way; routers never fragment, they just return ICMPv6 Packet Too Big.",
        "Now watch how an overzealous corp firewall ruins your night. Someone blocks all ICMP “for security.” Those “too big” alerts get dropped on the floor, your machine never learns its packets are dying, and every full-size segment vanishes into the dark unless the stack falls back to blind probing (PLPMTUD, RFC 4821). Don’t blanket-block ICMP, and clamp TCP MSS on PPPoE or VPN links so you never build packets the tunnel can’t carry.",
      ],
      show: { capture: "tcp-lifecycle", mark: "response-first" },
    },
  ],
  check: [
    {
      q: "Your ISP runs PPPoE with MTU 1492. What MSS does TCP announce over IPv4 and over IPv6?",
      a: ["IPv4: 1492 − 20 − 20 = **1452**. IPv6: 1492 − 40 − 20 = **1432**."],
    },
    {
      q: "Your gigabit LAN is spotless, yet TCP tops out near 940 Mbit/s. Where did the other 60 megabits go?",
      a: [
        "Wire overhead. Each full frame delivers 1460 bytes of TCP payload while taking 1538 bytes of line time (Ethernet header, FCS, preamble, inter-frame gap): `1460 / 1538 ≈ 94.9%`. With 12-byte TCP timestamps on, it’s `1448 / 1538 ≈ 94.1%`.",
      ],
    },
    {
      q: "On one network only, pings work and pages start to load, then everything hangs. What do you suspect first, and why do small packets survive?",
      a: [
        "A path MTU black hole. Some hop along the route has a smaller MTU than the endpoints expect, and a firewall is dropping the ICMP “fragmentation needed” or “Packet Too Big” replies. Small packets slip under the limit while full-size DF packets vanish silently.",
      ],
    },
  ],
};
