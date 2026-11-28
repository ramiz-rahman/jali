/**
 * Lesson 8: QUIC and HTTP/3: why a new transport on UDP, what the first packets contain (and why anyone can read
 * the first one), connection IDs, per-stream loss recovery, and how a browser learns to use it.
 */
import type { Lesson } from "../types";

export const quic: Lesson = {
  id: "quic",
  title: "QUIC and HTTP/3",
  promise:
    "See why the web ditched TCP for encrypted UDP, crack open its first flight, and watch your browser upgrade live.",
  minutes: 18,
  steps: [
    {
      title: "Why build a new transport on UDP?",
      body: [
        "After forty years, TCP got stuck in concrete. Decades of NATs, corp firewalls, and WAN “optimizers” hard-coded assumptions about TCP headers—drop a new TCP option on the wire and half the Internet silently eats it. Worse, TCP lives inside OS kernels, so rolling out fixes takes years. Engineers call that *ossification*.",
        "[[quic|QUIC]] (RFC 9000, 2021) broke out by building a brand-new transport **in user space over UDP** (the one transport middleboxes pass) and **encrypting nearly every header field** so nobody in the middle can meddle with what they can’t parse. It went after three chronic TCP headaches at once: double handshakes (TCP plus TLS burning two round trips before any request leaves), [[hol-blocking|head-of-line blocking]] across parallel streams, and connections tied rigidly to an IP/port 4-tuple.",
        "Open the Compare pane in the lab to put the TLS 1.3 and QUIC ladders side by side, and count the round trips before the first request goes out.",
      ],
      show: { kind: "compare", params: { a: "tls13", b: "quic-h3" } },
    },
    {
      title: "The Initial packet: transport and crypto fused",
      body: [
        "QUIC doesn’t stack TLS on top of a reliable stream. It embeds TLS 1.3’s handshake messages straight inside QUIC `CRYPTO` frames and steals the resulting keys to encrypt QUIC itself. Fusing both handshakes is how a single round trip sets up transport and encryption together: the client’s very first UDP datagram brings the TLS ClientHello along for the ride.",
        "That opening shot is a long-header **Initial** packet (RFC 9000 §17.2): flags naming the packet type, a 4-byte version (`0x00000001`), the [[dcid|destination connection ID]] and source connection ID, a token, length, packet number, and the payload holding ClientHello. Notice the size: clients pad Initial datagrams to **at least 1200 bytes**. Servers refuse to fire back more than 3× what they received before validating your IP (stopping UDP amplification attacks), so padding gives the server room for its cert flight while proving the path handles 1200-byte datagrams cleanly.",
      ],
      show: { capture: "quic-h3", mark: "client-initial" },
    },
    {
      title: "“Encrypted,” yet anyone on the wire can read it",
      body: [
        "QUIC Initial packets *are* encrypted, using keys any wiretapper can calculate in two lines of code. Those keys derive via HKDF from the client’s random first DCID plus a **hard-coded public salt** printed right in the RFC (`38762cf7f55934b34d179ae6a4c80cadccbb7f0a` for v1). Catch packet one and you can decrypt it cold, including the [[sni|SNI]] inside ClientHello.",
        "That’s intentional, not a flaw—think about the bootstrap problem. The server has to read packet one before any shared secret exists. Obfuscating Initials stops dumb middleboxes from ossifying around plaintext byte offsets, not adversaries or firewalls. Plenty of corp firewalls still filter QUIC by SNI, and Wireshark cracks Initial packets automatically with zero keys. Want to hide the hostname? You still need [[ech|ECH]], same as on TCP.",
        "Every flight *after* the Initial exchange locks down under real, secret keys.",
      ],
      show: { capture: "quic-h3", mark: "client-initial" },
    },
    {
      title: "Server Initial and Handshake packets",
      body: [
        "The server fires back its own **Initial** (carrying ServerHello plus an ACK, still under public Initial keys) packed together with **Handshake** packets (long header type 2, encrypted under real keys derived from the key exchange) carrying EncryptedExtensions, Certificate, CertificateVerify, and Finished—often inside one UDP datagram. Everything past ServerHello goes dark just like TLS 1.3, without TLS record framing or the legacy ChangeCipherSpec hack.",
        "The second the client verifies the server’s Finished, it sends its own and starts firing requests in **1-RTT packets**: one round trip total, versus two for TCP plus TLS. QUIC bans TLS 1.2 outright—always TLS 1.3, always mandatory ALPN (`h3` for HTTP/3, `doq` for DNS over QUIC).",
        "Holding a valid session ticket? The client can even send **0-RTT** early data in its opening flight, inheriting the exact same speed-versus-replay trade-off as TLS 1.3’s [[zero-rtt]].",
      ],
      show: { capture: "quic-h3", mark: "server-initial" },
    },
    {
      title: "Short headers: the wire goes quiet",
      body: [
        "Once 1-RTT keys kick in (server after sending Finished, client after checking it), QUIC shifts to lean **short-header** packets: one flag byte, the destination connection ID (no length byte needed, since the receiver knows the size it issued), a packet number, and encrypted payload. Header protection even masks the packet number, so wiretappers can count packets flying by without reading loss from sequence gaps. One optional bit (the *spin bit*) can flip once per RTT so network operators can measure latency, though endpoints are free to disable it.",
        "Past packet one, an observer gets almost nothing: a connection ID, packet lengths, and timing. Huge win for privacy, and a real headache for ops teams used to debugging TCP by reading plaintext headers off a mirror port.",
      ],
      show: { capture: "quic-h3", mark: "first-1rtt" },
    },
    {
      title: "Connection IDs: surviving IP switches",
      body: [
        "A TCP socket *is* its 4-tuple (source IP, source port, destination IP, destination port). Walk outside so your phone jumps from Wi-Fi to 5G and every TCP connection dies on the spot. QUIC cuts that tie by identifying sessions with [[connection-id|connection IDs]] chosen by each endpoint, letting a live connection **migrate cleanly across address changes**. Your machine sends from the new network, the server verifies reachability with a `PATH_CHALLENGE`, and your download keeps rolling—the same mechanism also shrugs off routers silently rebinding UDP NAT ports.",
        "To keep sniffers from tracking you across networks by your ID, peers hand each other spare IDs (`NEW_CONNECTION_ID`) and swap to a fresh one whenever the path changes (timing and payload sizes can still correlate you). Load balancers can also encode routing tags straight into server connection IDs (QUIC-LB) so migrating clients keep hitting the exact same backend.",
      ],
      show: { capture: "quic-h3", mark: "first-1rtt" },
    },
    {
      title: "Independent streams: killing head-of-line blocking",
      body: [
        "HTTP/2 packs dozens of parallel requests onto one TCP socket, yet TCP only knows *one* ordered byte stream. Drop one packet on shaky Wi-Fi and TCP holds back every byte behind it, even complete responses belonging to unrelated requests. On a lossy link, that transport-level [[http2|HTTP/2]] head-of-line blocking can run slower than six HTTP/1.1 sockets.",
        "QUIC builds independent streams straight into the transport. Lose a packet and *only* the streams riding inside that packet pause; every other stream keeps delivering to your app. QUIC also never reuses packet numbers within a number space (a retransmission gets a fresh packet number carrying the old frame data), wiping out TCP’s classic ambiguity over whether an ACK matched the original packet or the retry, which sharpens RTT and loss detection.",
        "Congestion control still mirrors TCP (CUBIC, BBR, whatever fits), except it runs in user space—so a CDN can ship a new congestion algorithm tomorrow without waiting on OS kernel updates.",
      ],
    },
    {
      title: "HTTP/3 and its trade-offs",
      body: [
        "[[http3|HTTP/3]] (RFC 9114) maps HTTP semantics onto QUIC streams: one request per stream, plus QPACK (RFC 9204) for header compression—rebuilt so one blocked stream can’t freeze the header table for everyone else. Your app code barely notices.",
        "Where it pays off depends on the link. On clean, low-RTT wired Ethernet, HTTP/3 and HTTP/2 run neck-and-neck; the real wins show up on flaky Wi-Fi, mobile handoffs, high-RTT links, and cold first loads. There are trade-offs too: plenty of corporate and hotel firewalls still block or throttle UDP/443 (browsers fall back to TCP), short UDP NAT timers demand keep-alives, and without NIC hardware offload QUIC burns more CPU per gigabit than mature kernel TCP.",
      ],
    },
    {
      title: "Catching your browser flip to HTTP/3",
      body: [
        'Without a DNS hint, browsers still open cold visits on TCP. The server upgrades them via an [[alt-svc|Alt-Svc]] header: `alt-svc: h3=":443"; ma=86400` (“I also speak HTTP/3 on UDP/443; remember that for 24 hours”). Your browser caches that per origin and races QUIC against TCP next time. With Lesson 4’s DNS [[https-record|HTTPS record]], it jumps straight to QUIC on visit one.',
        "Watch the switch happen live here. After its transfers, the Connection pane hits a fresh Cloudflare host your browser hasn’t talked to (`http=http/2`), fires one DoH request returning `alt-svc`, then checks the trace again—usually flipping straight to `http=http/3`. Stuck on `http/2`? Odds are strong UDP/443 is blocked on your network (or browser policy holds it on TCP), which is handy intel on any link you plug into.",
      ],
      show: { kind: "connection", params: {} },
      tryIt: {
        body: [
          "Hit Run in the Connection pane and read the HTTP/3 upgrade log at the bottom. Try it again later on a phone hotspot or office Wi-Fi—corporate and guest firewalls are where UDP/443 usually gets blocked.",
        ],
        open: { kind: "connection", params: {} },
      },
    },
  ],
  check: [
    {
      q: "Why can any passive wiretap decrypt a QUIC client’s Initial packet, and why didn’t the spec authors treat that as a flaw?",
      a: [
        "Initial keys come from the client’s plaintext DCID and a public RFC salt, so any sniffer can derive them. That’s deliberate: the server has to read packet one before any secret exists, and Initial encryption stops middlebox ossification rather than hiding data (TLS’s transcript catches tampering). Hiding SNI still takes ECH.",
      ],
    },
    {
      q: "A 200 KB page and image set loads over a link with 2% loss. Why does HTTP/3 usually beat HTTP/2 here?",
      a: [
        "Over TCP, one lost segment holds back every multiplexed HTTP/2 stream behind it until the hole heals. QUIC recovers per stream with sharper loss detection, so only the specific streams inside the lost packet wait.",
      ],
    },
    {
      q: "Your phone jumps from Wi-Fi to 5G mid-download. Why can QUIC survive it while TCP dies?",
      a: [
        "QUIC tracks connections by connection IDs rather than IP/port pairs, letting it validate the new path and keep streaming. TCP is tied to the 4-tuple, which just broke.",
      ],
    },
  ],
};
