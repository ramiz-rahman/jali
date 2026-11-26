/**
 * Lesson 3: what happens between plugging a device in and it reaching the Internet: ARP, DHCP, NAT, CGNAT, and
 * what a scan of the LAN can and cannot tell you.
 */
import type { Lesson } from "../types";

export const homeNetwork: Lesson = {
  id: "home-network",
  title: "Inside the local grid",
  promise:
    "Follow a device from its first broadcast shout to its first packet out, and ID everything hiding on your LAN.",
  minutes: 13,
  steps: [
    {
      title: "One room, one door out",
      body: [
        "Before your packets ever touch the open net, they have to get out of your own house. Your home LAN is just one [[cidr|subnet]] (usually `192.168.0.0/24` or `192.168.1.0/24`) wired to one router guarding the exit as your [[gateway]]. Devices inside that room talk straight to each other with link-layer frames; anything addressed outside gets handed to the router.",
        "One hitch right away: apps talk in IP addresses, yet Ethernet and Wi-Fi frames only deliver to MAC addresses. Something has to translate IPs into hardware addresses on the fly, and on IPv4 that’s [[arp]].",
      ],
    },
    {
      title: "ARP: shouting into the room",
      body: [
        "Need to reach `192.168.1.1`? Your machine yells a broadcast to `ff:ff:ff:ff:ff:ff`: “Who has `192.168.1.1`? Tell `192.168.1.20`.” That rides in EtherType `0x0806` with a 28-byte payload. Whoever owns that IP answers directly by unicast with its MAC, and your OS caches the mapping for tens of seconds to a few minutes without ever surfacing it.",
        "Problem is, ARP trusts *anybody*. Zero crypto, zero verification. Any rogue host on the Wi-Fi can answer for an IP it doesn’t own—or fire off an unprompted *gratuitous* ARP claiming to be your router—and route traffic straight through itself. That’s ARP spoofing, and why managed corp switches run Dynamic ARP Inspection.",
        "IPv6 throws broadcasts out completely. [[ndp]] handles discovery over ICMPv6 using a solicited-node multicast address, waking only hosts whose addresses end in the same 24 bits instead of shouting at the whole room.",
      ],
      show: { capture: "home-lan", mark: "arp-request" },
    },
    {
      title: "The reply, and how scanners map your house",
      body: [
        "The ARP reply comes back unicast with the target’s MAC inside, and every LAN scanner rides that exact exchange. Run `arp -a` and you’re just dumping your local cache; tools like `nmap` sweep a whole subnet by asking “who has?” down the IP range. Any IPv4 box that wants to talk has to answer ARP, making it hard to stay invisible. Sleeping gear and IPv6-only hosts are your main blind spots.",
        "Notice what ARP actually hands you: **hardware identity at layer 2**. Take the first three bytes of any MAC and run an [[oui]] lookup—those bytes name the organization that registered the block, usually the chip or device maker. That’s how a passive scan labels hosts “Apple” or “Espressif” without ever touching a port.",
      ],
      show: { capture: "home-lan", mark: "arp-reply" },
    },
    {
      title: "DHCP: getting papers on the local net (DORA)",
      body: [
        "A fresh device hitting your Wi-Fi has no IP at all, so it shouts from `0.0.0.0` to `255.255.255.255`, UDP port 68 to port 67. [[dhcp]] hands out network papers in four quick steps called [[dora]]:",
        "- **Discover**: shouts “any DHCP server alive in here?”\n- **Offer**: a server proposes an IP, subnet mask, router (option 3), DNS servers (option 6), and a lease clock (option 51).\n- **Request**: the client accepts one offer by broadcast, naming the IP in option 50 so any rival servers stand down.\n- **Acknowledge**: the server locks the lease in.",
        "Before claiming the IP, a clean host sends an ARP probe (RFC 5227) to verify nobody else already holds it. It tries to renew its [[lease]] by unicast halfway through (T1) and falls back to broadcast rebinding at 87.5% (T2). No DHCP server answering? An IPv4 host gives itself a `169.254.x.x` link-local address. Spot one on your machine and stop blaming the ISP—your local DHCP just failed.",
      ],
      show: { capture: "home-lan", mark: "dhcp-discover" },
    },
    {
      title: "Offer and Ack: the levers running your LAN",
      body: [
        "Those Offer and Ack packets steer the whole house: your default gateway, your DNS resolvers, and how long IPs stick. Want every device at home pointing at a new DNS resolver? Flip it once in DHCP instead of hunting through twenty gadgets one by one.",
        "Short leases keep busy café Wi-Fi from running dry, while long leases keep home devices steady. Even “static IP reservations” in your router UI are just DHCP rules pinned to a MAC address (or client ID).",
        "Depending on a flag in the Discover, the server answers by broadcast or unicast. Inspect the Offer and Ack beside this lesson and pull out options 53 (message type), 54 (server ID), and 51 (lease time).",
      ],
      show: { capture: "home-lan", mark: "dhcp-offer" },
    },
    {
      title: "NAT and PAT: hiding a house behind one IP",
      body: [
        "Everything on your LAN lives on [[private-address|RFC 1918 private addresses]] (`10/8`, `172.16/12`, `192.168/16`) that public Internet routers drop on sight. Your router holds one public IP and runs [[nat]]—specifically [[pat]]. On every outbound packet, it swaps your private source IP for its public IP, picks a source port (reusing yours if free), and logs the 5-tuple in a state table. Replies hit that table and get rewritten back to your machine.",
        "Most home-network quirks live inside that table. Unsolicited inbound packets have no entry and get dropped—handy side effect, not a real firewall policy. Idle UDP slots expire in tens of seconds to a few minutes (RFC 4787 asks for at least two, which is why apps send keep-alives), while established TCP entries linger for hours or days. A port forward is just a permanent pinhole you typed in by hand. And any protocol that packs IP addresses inside its own payload breaks behind NAT, needing router helpers (ALGs) or STUN and ICE just to get a video call through.",
        "IPv6 throws NAT out completely, giving every host a globally routable IP. Keep the router’s stateful firewall turned on anyway (RFC 6092) so strangers still can’t walk straight into your LAN.",
      ],
    },
    {
      title: "CGNAT: when your “public” IP isn’t yours",
      body: [
        "Because IPv4 ran dry years ago, plenty of ISPs stack a *second* NAT upstream of their subscribers: [[cgnat]]. Two clear tells give it away: your router’s WAN address sits inside **`100.64.0.0/10`** (RFC 6598, reserved strictly for carrier-grade NAT), or your router’s WAN IP doesn’t match what a “what is my IP” check shows (assuming no VPN or second router of your own).",
        "Behind CGNAT, your home port forwards do nothing. Inbound IPv4 is dead unless your ISP gives you PCP, hands you a real public IP, or you punch a tunnel outbound. Worse, you share one exit IP with strangers, so their bot traffic or scraping triggers rate limits and CAPTCHAs on *you*.",
        "Your cleanest escape is IPv6, which most CGNAT ISPs deliver natively. Keep an eye on traceroute too: a `100.64/10` hop right past your home router is a strong clue, even if not 100% proof.",
      ],
      show: { kind: "path", params: { scan: "sample-path" } },
    },
    {
      title: "Reading a device list, and spotting ghost MACs",
      body: [
        "The Devices pane shows what our sample LAN dump pulled: IP, MAC, hardware vendor via [[oui]], and any hostname leaked by [[mdns]] or DHCP. Browsers stay sandboxed off your raw LAN, so to audit your own house you run one local command and drop the output into Scans.",
        "Don’t freak out when a row says “unknown” vendor. Modern phones and laptops spin up a [[randomised-mac]] per Wi-Fi network so malls and wardrivers can’t track them by silicon. Check the second hex digit of the first byte: `2`, `6`, `A`, or `E` means the *locally administered* bit (bit 1) is flipped on—made up in software, so no manufacturer OUI will ever match it.",
        "An unknown box starting with `a2:`, `3e:`, or `d6:` is almost certainly a phone running Private Wi-Fi Address. Forget the network and it rolls a brand-new MAC, which makes MAC-based router bans easy to dodge.",
      ],
      show: { kind: "devices", params: { scan: "sample-devices" } },
      tryIt: {
        body: [
          "Sweep your own house. Open Scans, grab the command for your OS (`arp -a` runs everywhere), paste the output back in, and account for every single row. Anything you can’t place is where you dig first.",
        ],
        open: { kind: "scans", params: {} },
      },
    },
  ],
  check: [
    {
      q: "What makes a DHCP Discover packet stick out compared to ordinary traffic?",
      a: [
        "The host doesn’t have an IP yet: source `0.0.0.0`, destination `255.255.255.255`, UDP 68 to 67, sent to the link-layer broadcast MAC so it can find a server it has never met.",
      ],
    },
    {
      q: "Your router’s WAN IP reads `100.72.4.19`. What did you just catch, and what breaks?",
      a: [
        "`100.72.4.19` falls inside `100.64.0.0/10`, which almost certainly means ISP CGNAT. Your router’s port forwards won’t open inbound IPv4 connections because you don’t control the upstream NAT; you’ll need ISP help, IPv6, or an outbound tunnel.",
      ],
    },
    {
      q: "A host pops up in your scan with MAC `da:5b:…` and no vendor. What is it?",
      a: [
        "`0xda` has the locally administered bit set (its second hex digit is `a`, low bits `10`). On phones and laptops that’s almost always a randomised MAC, so there’s no hardware OUI to match.",
      ],
    },
  ],
};
