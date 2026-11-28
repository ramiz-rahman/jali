/**
 * Lesson 4: DNS from the packet up: the resolution path, caching, record types, encrypted transports, DNSSEC, and
 * the HTTPS record that lets a browser start on HTTP/3.
 */
import type { Lesson } from "../types";

export const dns: Lesson = {
  id: "dns",
  title: "DNS, from the wire up",
  promise:
    "Trace a lookup from your machine to the root, see what encrypted DNS actually hides, and read the record that switches on HTTP/3.",
  minutes: 14,
  steps: [
    {
      title: "The lookup chain",
      body: [
        "Humans remember names; routers only care about numbers. DNS is the phonebook holding the whole grid together, and it leaks a lot more than most people realize.",
        "When you punch `example.com` into a browser, your OS’s *stub resolver* sends one quick question to whatever [[resolver]] you’re pointed at—your router forwarding upstream, your ISP, or a public box like `1.1.1.1` or `8.8.8.8`. Your stub sits tight; the recursive resolver does the running.",
        "On a cold cache, that resolver climbs the tree from the top. First it asks a **root server** (13 named letters, `a` through `m`, served from well over a thousand anycast nodes worldwide) who runs `.com`. Next it asks a `.com` **TLD server** who owns `example.com`. Finally it hits the [[authoritative]] server for the actual IP. Because every tier caches aggressively, almost no lookup ever walks the whole chain—which is why DNS feels instant right up until you visit an obscure domain on a cold cache and watch everything stall before TCP even starts.",
      ],
      show: { capture: "dns", mark: "query-a" },
    },
    {
      title: "One query on the wire",
      body: [
        "Crack open the capture. A DNS message starts with a tight 12-byte header (transaction ID, flags, four section counts), followed by the payload. Here it’s classic UDP to port 53, just a few dozen bytes, with **RD** (Recursion Desired) flipped on and one question: QNAME `example.com`, QTYPE `A`, QCLASS `IN`. That 16-bit transaction ID plus a random source port is all that keeps off-path spoofers from forging a reply on classic DNS—32 bits isn’t much armor.",
        "Watch how domain names sit on the wire: no dots, just length-prefixed labels like `7example3com0`. Spot it in the Bytes tab. Answers normally fly home in one UDP datagram; if a reply won’t fit, the server flips on **TC** (Truncated) and your machine retries over TCP. With EDNS0 (RFC 6891), clients advertise their UDP ceiling, kept near 1232 bytes today so replies never fragment.",
      ],
      show: { capture: "dns", mark: "query-a" },
    },
    {
      title: "Reading the answer: records, TTLs, and flags",
      body: [
        "The response echoes your question and appends the answer records underneath—each with a name, type, class, **TTL**, and data. Look at four header flags first: **QR** tells you it’s a response, **RA** says the server does recursion, and **AA** (authoritative answer) lights up only when the zone’s own server answered, never on a cached reply.",
        "Then read **RCODE**: `0` is `NOERROR`, `3` is `NXDOMAIN` (no such name), and `2` is `SERVFAIL` (the resolver choked—broken DNSSEC signatures show up right here).",
        "One thing that trips rookies up: `NOERROR` with an empty answer is *not* `NXDOMAIN`. An empty `NOERROR` from a recursive resolver means the domain exists, it just has no record of the type you asked for (check the SOA in the authority section to confirm). That’s how an IPv4-only server answers when your machine asks for `AAAA`.",
      ],
      show: { capture: "dns", mark: "response-a" },
    },
    {
      title: "Caching and the TTL clock",
      body: [
        "The [[ttl-dns|TTL]] is a countdown in seconds telling every cache how long it may reuse an answer. Query twice and watch the number drop live. A 300-second TTL means a DNS change takes up to five minutes to clear out, assuming every resolver honors it (some floor tiny TTLs upward, and browsers keep their own private cache too). Migrating a server to a new IP? Drop the TTL *at least one full old-TTL before* the cutover, flip the record, then raise it back up.",
        "Even “not found” replies get cached. **Negative caching** (RFC 2308) holds onto `NXDOMAIN` and empty answers for the smaller of the zone’s SOA TTL and its MINIMUM field, so looking up a fresh subdomain five minutes before you publish it can leave your resolver swearing it doesn’t exist long after it’s live.",
        "TTL is always a trade: short timers buy fast failover and traffic steering, at the cost of extra queries and zero cushion if your authoritative DNS ever goes dark.",
      ],
      show: { capture: "dns", mark: "response-a" },
    },
    {
      title: "The record types you actually read",
      body: [
        "- **A** / **AAAA**: IPv4 and IPv6 addresses. Modern clients ask for both and race the connections (“Happy Eyeballs”, RFC 8305, giving IPv6 roughly a 250 ms head start).\n- **CNAME**: an alias pointing to another hostname; banned at a zone apex or beside sibling records.\n- **NS**: names the zone’s authoritative servers. **SOA**: zone metadata and the negative-cache timer.\n- **MX**: mail servers. **TXT**: freeform strings carrying SPF, DKIM, and domain-ownership proofs.\n- **PTR**: reverse lookup from IP back to name, under `in-addr.arpa` (or `ip6.arpa` for IPv6).\n- **HTTPS** (type 65) and **SVCB** (type 64): service parameters telling clients how to connect before packet one.",
        "When you read [[a-record|A and AAAA]] lookups in the wild, expect alias chains (CNAME to CNAME to A) and multi-IP answers. Clients usually hit the first IP listed, so rotating their order gives you basic round-robin balancing.",
      ],
    },
    {
      title: "Encrypted DNS: what it hides, and what leaks anyway",
      body: [
        "Classic UDP DNS is an open diary. Any Wi-Fi snoop, corp gateway, or ISP router on your path can log every domain you look up or inject forged answers on the fly. [[dot|DNS over TLS]] (TCP 853, RFC 7858), [[doh|DNS over HTTPS]] (TCP 443, RFC 8484), and DNS over QUIC (UDP 853, RFC 9250) seal those queries inside an encrypted pipe between you and your resolver.",
        "Just stay sharp about what that actually buys. Encrypted DNS blinds **the wire between you and the resolver** and stops on-path tampering. It hides nothing from the resolver itself, which still logs every domain tied to your IP. And the millisecond you open the real connection, the destination IP sits wide open in IP headers—plus without ECH, the [[sni|SNI]] in your TLS ClientHello announces the domain anyway.",
        "DoT runs on its own dedicated port, making it trivial for a corp firewall to spot and kill. DoH blends into regular HTTPS on 443, which drives enterprise admins up the wall. Pick based on who you’re keeping out of your business.",
      ],
    },
    {
      title: "DNSSEC: signed, not secret",
      body: [
        "[[dnssec|DNSSEC]] puts cryptographic signatures on DNS records. A zone publishes its public keys (`DNSKEY`), signs each record set (`RRSIG`), and its parent holds a hash of that key (`DS`), chaining trust all the way up to the root key. A *validating* resolver checks that chain; if it holds, it sets the **AD** (Authenticated Data) bit for clients that ask (with DO or AD set). If validation fails, it refuses to hand back a poisoned record and returns `SERVFAIL`.",
        "Know its limits before leaning on it. DNSSEC proves authenticity, *not* secrecy—queries and replies still ride in plaintext unless paired with DoH or DoT. Your OS stub usually trusts the resolver’s [[ad-bit|AD bit]] without verifying signatures locally, so it only protects you over a clean hop to a resolver you trust. And signing is still patchy; most domains aren’t signed.",
        "The Probe pane asks a validating resolver for `cloudflare.com` and shows whether AD came back lit.",
      ],
      show: { kind: "probe", params: { domain: "cloudflare.com" } },
    },
    {
      title: "The HTTPS record: briefing your browser early",
      body: [
        "Right alongside `A` and `AAAA`, modern browsers query type 65: the [[https-record|HTTPS record]] (RFC 9460). Look at the reply in this capture—it carries `alpn=h3,h2`, tipping your browser off before a single TCP SYN leaves your machine that the server speaks HTTP/3 and HTTP/2. It can also bundle a port, IP hints, and an `ech` public key for Encrypted Client Hello.",
        "Without it, every fresh visit starts over TCP+TLS and only hears about HTTP/3 afterward via an [[alt-svc]] header. With it, packet one can be QUIC. Its alias mode (priority 0) also finally solves the old rule banning CNAMEs at a zone apex.",
        "Query and response sit in separate frames in the capture—check both.",
      ],
      show: { capture: "dns", mark: "response-https" },
    },
    {
      title: "Pull the records yourself",
      body: [
        "Pop open a terminal and run `dig` (built into macOS and Linux; WSL or BIND tools on Windows):",
        "```\ndig +short cloudflare.com A\ndig cloudflare.com HTTPS\ndig +dnssec cloudflare.com\n```",
        "Look for the `RRSIG` and the `ad` flag from a validating resolver, then compare what your local resolver hands back against `@1.1.1.1`. When a CDN domain returns different IPs, you just caught DNS traffic steering live.",
        "The Probe pane runs those exact same queries straight from your browser over public DoH.",
      ],
      show: { kind: "probe", params: { domain: "cloudflare.com" } },
      tryIt: {
        body: [
          "Run a domain you actually use through the Probe—your own site, your employer’s, your bank’s. Check which resolver answered, how much TTL is left, whether DNSSEC validates, and if its HTTPS record advertises `h3`.",
        ],
        open: { kind: "probe", params: { domain: "cloudflare.com" } },
      },
    },
  ],
  check: [
    {
      q: "You ask for `AAAA` and the resolver returns `NOERROR` with zero answers. Is the domain dead?",
      a: [
        "No. A missing domain returns `NXDOMAIN`. An empty `NOERROR` means the hostname exists, it just has no IPv6 `AAAA` record—typical for an IPv4-only server.",
      ],
    },
    {
      q: "You’ve turned on DNS-over-HTTPS. Name two clues a sniffer on your local network can still pull about where you’re connecting.",
      a: [
        "The destination IP on every connection, and the plaintext SNI inside your TLS ClientHello (unless ECH is active *and* its HTTPS-record lookup was encrypted too), plus packet timing and volume.",
      ],
    },
    {
      q: "What does the AD bit claim, and when should you actually trust it?",
      a: [
        "It claims the recursive resolver verified the answer’s DNSSEC signatures. Only trust it over a protected link to a resolver you trust—anyone sitting on a plaintext hop can flip that bit on a forged packet.",
      ],
    },
  ],
};
