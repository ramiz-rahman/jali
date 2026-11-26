/**
 * Lesson 7: the TLS 1.3 handshake, message by message: what a passive observer can read, what is encrypted from
 * ServerHello on, the post-quantum key share, 0-RTT's replay problem, and ECH.
 */
import type { Lesson } from "../types";

export const tls: Lesson = {
  id: "tls",
  title: "TLS 1.3: the handshake in the clear",
  promise:
    "See every byte a passive tap can sniff, watch the exact moment the tunnel snaps shut, and count what each round trip buys.",
  minutes: 17,
  steps: [
    {
      title: "What TLS adds to TCP",
      body: [
        "Time to lock the pipe down. Plain TCP crosses the wire wide open—anyone with a tap on the line can read every word or alter it on the fly. [[tls|TLS]] seals that stream with three locks: **authentication** (proving who the server is with a [[certificate]] chained to a root your OS trusts), **confidentiality** (turning payload bytes unreadable to sniffers), and **integrity** (catching any single bit changed in transit). TLS doesn’t care about HTTP; anything running over TCP can ride inside it.",
        "Take a look at the Ladder tab beside this lesson. I lined up one synthetic TLS 1.3 connection: TCP handshake first, then TLS. Count the round trips before any data leaves. TCP burns one RTT, and TLS 1.3 adds just **one** more before the client fires its encrypted request. TLS 1.2 needed two—cutting that extra round trip was the headline speed win of RFC 8446 (2018).",
      ],
      show: { kind: "ladder", params: { capture: "tls13" } },
    },
    {
      title: "Packet one: the ClientHello",
      body: [
        "Right behind TCP’s final ACK, your client fires off a [[client-hello|ClientHello]]. It’s the chattiest packet on the modern net, and it rides **completely in the clear** because neither side has encryption keys yet. Everything a passive wiretap learns about your connection sits right here: 32 random bytes, offered cipher suites (RFC 8446 trims TLS 1.3 down to five clean picks like `TLS_AES_128_GCM_SHA256` `0x1301` and `TLS_CHACHA20_POLY1305_SHA256` `0x1303`), and a list of extensions.",
        "Open the ClientHello in the packet pane and hunt down the extensions that matter: `server_name` (SNI), `application_layer_protocol_negotiation` (ALPN), `supported_versions`, `supported_groups`, `key_share`, `signature_algorithms`, and `psk_key_exchange_modes`. Spot any weird placeholder hex values? Browsers inject random *GREASE* values so sloppy servers don’t hard-code rigid layouts—and passive fingerprinters like JA3 and JA4 hash this exact extension blueprint to tell Chrome apart from curl or malware.",
      ],
      show: { capture: "tls13", mark: "client-hello" },
    },
    {
      title: "SNI and ALPN: who you want and how you talk",
      body: [
        "[[sni|SNI]] announces the target hostname in plaintext so a server holding one IP and ten thousand sites knows which certificate to pull before encrypting anything. That makes SNI the crown jewel for ISPs, censors, and corp firewalls: they can’t see your URL path or page content, yet they read every exact **domain** you hit.",
        "[[alpn|ALPN]] (RFC 7301) hands the server an ordered menu of app protocols your client speaks (usually `h2` and `http/1.1`), and the server locks in its pick inside its encrypted reply. That saves a whole upgrade round trip—the second the handshake finishes, both ends already know they’re talking HTTP/2. QUIC uses the exact same field to call `h3`.",
      ],
      show: { capture: "tls13", mark: "client-hello" },
    },
    {
      title: "supported_versions and key_share: lying to survive",
      body: [
        "Inspect the version fields in the ClientHello and catch a deliberate bluff: `legacy_version` says `0x0303` (TLS 1.2), and the outer record layer claims an equally old value (`0x0301` or `0x0303`). Old corp middleboxes and buggy servers hard-dropped anything advertising a newer version, nearly killing TLS 1.3 before launch—so the spec froze the old bytes at 1.2 and smuggled the real version offer into the `supported_versions` extension (`0x0304` for 1.3).",
        "The [[key-share|key_share]] extension is how TLS 1.3 hits 1-RTT. Instead of waiting around to agree on math first, your client *guesses* which key-exchange group the server wants (almost always X25519) and fires its public key right inside ClientHello alongside a backup list. Guess right, and the server replies with its share so both sides derive keys in one flight. Guess wrong, and the server bounces back a `HelloRetryRequest`, costing an extra round trip.",
        "Every full TLS 1.3 handshake forces ephemeral key exchange (ECDHE or finite-field DHE); static RSA key exchange is gone (only PSK-only resumption skips it). Steal the server’s private certificate key five years later and recorded captures still stay locked tight: [[forward-secrecy]].",
      ],
      show: { capture: "tls13", mark: "client-hello" },
    },
    {
      title: "Post-quantum armor: X25519MLKEM768",
      body: [
        "A large enough quantum computer breaks elliptic-curve Diffie-Hellman. Well-funded players can record encrypted fiber traffic today and crack it years later—*harvest now, decrypt later*. That’s why key exchange had to upgrade now; signatures can wait because they only matter while the handshake runs.",
        "[[x25519mlkem768|X25519MLKEM768]] glues two exchanges back-to-back: proven X25519 plus ML-KEM-768, NIST’s FIPS 203 standard born from Kyber. Breaking the tunnel means breaking **both**, hedging against any surprise flaw in the newer lattice math. The catch is packet size: your client key share jumps from 32 bytes to 1216 (1184 for ML-KEM), and the server’s hits 1120. One ClientHello now spills past a single 1500-byte TCP segment, which promptly broke old firewalls assuming the whole hello fits in one packet.",
        "Chrome shipped a Kyber hybrid by default in 124 and switched to the final ML-KEM codepoint (`0x11EC`) in 131, with Cloudflare negotiating it live. Open the Connection pane—once Cloudflare’s trace loads, the “Key exchange” row tells you whether your browser is already running post-quantum crypto.",
      ],
      show: { kind: "connection", params: {} },
    },
    {
      title: "ServerHello: the curtain drops",
      body: [
        "The server picks a cipher suite and TLS 1.3, then fires back its own public key share in **ServerHello**. That’s the final plaintext handshake message on the wire. Combining both shares, each side derives the shared secret, runs it through HKDF to mint handshake traffic keys, and **every handshake message after this goes dark**.",
        "Watch the next frames in the capture: `EncryptedExtensions`, `Certificate`, `CertificateVerify`, and `Finished` are all hiding inside opaque records Wireshark labels “Application Data” (TLS 1.3 stamps outer record type `23` on every protected record so handshake traffic looks identical on the wire). Huge privacy upgrade over TLS 1.2: **even the server’s certificate is encrypted now**, so a passive tap can’t scrape the cert to see who you’re talking to.",
      ],
      show: { capture: "tls13", mark: "server-hello" },
    },
    {
      title: "The phantom ChangeCipherSpec",
      body: [
        "Right behind ServerHello rides a 1-byte `ChangeCipherSpec` record. Back in TLS 1.2, it announced “my next messages are encrypted.” In TLS 1.3, it does literally nothing—it’s middlebox compatibility mode, dropped onto the wire solely so ossified firewalls mistake the flow for a TLS 1.2 resumption instead of killing it.",
        "Next lands the first encrypted record. Your client verifies the server’s cert chain and `CertificateVerify` signature, sends its own `Finished` (an HMAC over the entire handshake transcript proving nobody altered a single bit), and blasts its first HTTP request in the exact same flight. One round trip after TCP, and the tunnel is live.",
      ],
      show: { capture: "tls13", mark: "change-cipher-spec" },
    },
    {
      title: "0-RTT: zero wait, replay danger",
      body: [
        "Dial back into a server that already handed you a session ticket and both ends can spin up a pre-shared key on the spot. Your client can pack **early data** straight into its very first flight, encrypted under that ticket key: [[zero-rtt|0-RTT]], putting your request on the wire before the handshake even finishes.",
        "The catch is that nothing in that opening flight proves it’s fresh. A wiretapper can copy those encrypted bytes and send them to the server a second time (a [[replay|replay attack]]), and the server will validly decrypt and run them again. Early data also gives up [[forward-secrecy]] if the server’s ticket key ever leaks. Keep 0-RTT strictly for safe, repeatable reads (`GET`, never a payment); front-end proxies tag early requests with `Early-Data: 1`, and origins can bounce risky ones with `425 Too Early` (RFC 8470) to force a clean retry. When in doubt, leave it off.",
      ],
    },
    {
      title: "ECH: closing the last plaintext leak",
      body: [
        "Lock the whole handshake down and three leaks still survive: destination IP, traffic timing, and [[sni|SNI]]. [[ech|Encrypted Client Hello]] blacks out SNI. Your browser seals the real *inner* ClientHello (hostname included) under a public key fetched from the site’s [[https-record|HTTPS DNS record]]. All a wiretap sees is a decoy *outer* ClientHello carrying a shared front name (like Cloudflare’s public front, shared across millions of sites) plus an unreadable blob.",
        "ECH only hides your target if your DNS lookup is encrypted too *and* the destination IP hosts a crowd of domains—plaintext DNS leaks the name a millisecond earlier, and a single-site IP gives it away on its own. That’s why the modern stealth stack locks together in one chain: [[doh]] for the lookup, the HTTPS record for the key, and ECH for the hello. Because it defeats SNI-based censors and corp filters, plenty of networks block it outright.",
      ],
      show: { kind: "probe", params: { domain: "cloudflare.com" } },
    },
  ],
  check: [
    {
      q: "On a standard TLS 1.3 wire capture, which handshake messages can a passive tap read and which stay dark?",
      a: [
        "ClientHello (SNI, ALPN, versions, suites, key shares) and ServerHello ride in plaintext. EncryptedExtensions, the server’s Certificate, CertificateVerify, and Finished are all encrypted. Turn on ECH and the real inner ClientHello goes dark too.",
      ],
    },
    {
      q: "Why does a TLS 1.3 ClientHello lie and stamp TLS 1.2 into its `legacy_version` field?",
      a: [
        "Old middleboxes and buggy servers hard-dropped handshakes advertising unknown version numbers, so TLS 1.3 froze the legacy field at `0x0303` (1.2) and moved real version negotiation into the `supported_versions` extension.",
      ],
    },
    {
      q: "0-RTT data is encrypted—so why can an attacker still replay it?",
      a: [
        "Encryption hides payload; it doesn’t prove freshness. Because the server hasn’t contributed fresh randomness before the client’s first flight, resending the exact recorded ciphertext still decrypts validly. Servers have to track anti-replay state or restrict 0-RTT strictly to replay-safe requests.",
      ],
    },
  ],
};
