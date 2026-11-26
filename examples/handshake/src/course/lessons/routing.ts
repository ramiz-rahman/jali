/**
 * Lesson 9: how a packet finds its way, and how traceroute exploits TTL to show the path. The skill taught is
 * reading the output honestly: `* * *`, latency at one hop, asymmetric return paths.
 */
import type { Lesson } from "../types";

export const routing: Lesson = {
  id: "routing",
  title: "Routing and traceroute",
  promise:
    "Read a traceroute without getting fooled by fake latency, silent hops, or asymmetric return paths.",
  minutes: 13,
  steps: [
    {
      title: "Every packet carries a hop budget",
      body: [
        "Last stretch, kid. You know how a packet is built, how it leaves your house, and how it locks itself down. Now let’s see how it actually finds its way across the planet—and why traceroute fools almost everyone who reads it.",
        "Every IP header carries an 8-bit [[ttl|TTL]] (called *hop limit* on IPv6). Each router along the way subtracts 1 before forwarding; hit zero and the router drops the packet. That kill switch stops routing loops from leaving packets circling forever—255 hops max and they’re gone. (RFC 791 wrote TTL in seconds on paper, yet every router in reality just counts hops.)",
        "Operating systems pick different starting budgets: 64 on Linux and macOS, 128 on Windows, and 255 on many routers. Seen from the receiving end, leftover TTL doubles as a passive fingerprint—catch a packet arriving at TTL 52 from a Linux box and you can guess it crossed ~12 hops to reach you. Look at the packet pane: one traceroute probe, a UDP datagram with `TTL = 1`. It won’t get past your home router.",
      ],
      show: { capture: "traceroute", mark: "ttl-1" },
    },
    {
      title: "Time Exceeded: making routers answer",
      body: [
        "When a router drops a packet for hitting TTL 0, it’s supposed to notify the sender with an ICMP **Time Exceeded** message (type 11 code 0; ICMPv6 type 3), stamped with *its own* IP as the source. Inside that error, it quotes back the dead packet’s IP header plus at least the next 8 bytes (most modern routers quote more)—just enough to recover the original UDP/TCP ports or TCP sequence number.",
        "That’s the entire hack behind [[traceroute]]. Send a probe at TTL 1: hop one drops it and gives up its IP. Send TTL 2: hop two drops it and answers. Walk the counter up, matching every reply back to its probe using those quoted bytes.",
      ],
      show: { capture: "traceroute", mark: "exceeded-1" },
    },
    {
      title: "Stepping the TTL to walk the route",
      body: [
        "The next probe leaves with TTL 2. Router one ticks it down to 1 and forwards it; router two ticks it to 0, drops it, and fires back its own Time Exceeded. Classic traceroute fires three probes per hop to escalating high UDP ports starting at `33434`, waiting a few seconds each, up to 30 hops by default. Those three millisecond numbers per line are your three probe round trips.",
        "Different tools probe with different protocols. Unix `traceroute` sends UDP, Windows `tracert` sends ICMP echo, `traceroute -I` (ICMP) and `-T` (TCP, Linux) switch modes, and `mtr` probes continuously while tracking loss per hop. When a firewall eats one probe type, switch protocols—boxes frequently block high UDP ports while letting ICMP echo or TCP 443 sail right through.",
      ],
      show: { capture: "traceroute", mark: "ttl-2" },
    },
    {
      title: "Hop two’s reply, and what a hop actually is",
      body: [
        "Look at hop two’s reply: its source IP belongs to the router interface the *reply* exited from, which under asymmetric routing doesn’t have to be the port your probe came in on. A hop is one router interface, not a building; a core backbone router with forty ports shows different IPs depending on which cable you hit. That’s why reverse DNS hostnames (`ae-1.r21.nycmny01.us.bb.example.net`) are worth reading—operators often encode router role, city code, and port right into the name.",
        "Between your home and a distant server there are usually 8 to 20 hops: your own router (a private RFC 1918 IP), maybe an ISP CGNAT box (`100.64.0.0/10`, remember Lesson 3), ISP routers, one or more transit or peering backbones, and finally the target’s edge.",
      ],
      show: { capture: "traceroute", mark: "exceeded-2" },
    },
    {
      title: "Touchdown: how the trace knows to stop",
      body: [
        "When a probe finally carries enough TTL to land on the actual destination, the target doesn’t return Time Exceeded—it *answers*. Hit a closed high UDP port and it fires back ICMP **Port Unreachable** (type 3 code 3); send ICMP echo and you get an Echo Reply; probe TCP and you get a SYN-ACK or RST. Catching that reply tells traceroute the run is over.",
        "Our capture closes on that exact final reply. The next steps pull a synthetic sample path into the lab, built to look like a real home-to-server run with a home router, ISP hops, one silent hop, and the target.",
      ],
      show: { capture: "traceroute", mark: "final-reply" },
    },
    {
      title: "Asterisks: silence isn’t a dead router",
      body: [
        "Spot `* * *` on a row? That just means all three probes timed out with no reply. It does **not** mean the router is down—it literally forwarded your next probes, because later hops answered. Usually the operator disabled ICMP Time Exceeded, a firewall dropped the replies, or the router rate-limits ICMP errors heavily.",
        "Only worry about `* * *` when it runs all the way to the **end** and nothing past it ever answers. Even then, you’re either hitting a real drop or a destination that ignores your probe type, so retry with ICMP or TCP before calling an outage. In the sample path, hop 3 prints `* * *` while hop 4 onward answer cleanly (harmless), and hop 2 sits at `100.64.0.1`—the CGNAT tell from Lesson 3.",
      ],
      show: { kind: "path", params: { scan: "sample-path" } },
    },
    {
      title: "The #1 rookie latency trap",
      body: [
        "Most people see “hop 7 spiked to 140 ms” and blame that router for slowness. Almost always wrong. Routers forward your real packets in dedicated silicon (the *fast path*), while crafting ICMP Time Exceeded replies gets punted to the router’s general-purpose management CPU (the *slow path*) at bottom priority, often throttled by control-plane policing. That 140 ms is just a management CPU taking its turn to write back.",
        "Use a dead-simple test: if hop 7 reads 140 ms while hops 8, 9, and the destination all clock 20 ms, hop 7 is completely fine—your real traffic zipped straight through its hardware at line rate. A real bottleneck **persists to the end**: latency or loss jumps at hop N and stays high on every single hop past it, destination included.",
        "Same rule holds for packet loss. 40% loss at one middle hop with 0% at the destination is just ICMP rate-limiting; real loss carries all the way home.",
      ],
      show: { kind: "path", params: { scan: "sample-path" } },
    },
    {
      title: "What traceroute hides from you",
      body: [
        "- **[[asymmetric-routing|Asymmetric paths]].** Each network chooses its own exits, so replies often take a completely different highway home than your probes took out. Traceroute maps only the *forward* hops, yet every RTT includes that invisible return trip—a latency jump at one hop might just be a longer road back.\n- **[[ecmp|Load balancing (ECMP)]].** Core routers hash IPs and ports to spread flows across parallel links. Classic traceroute bumps the UDP port on every probe, so consecutive hops bounce across different physical paths and stitch together a route that never existed. Paris traceroute and flow-locked `mtr` keep the ports steady.\n- **Hidden hops.** MPLS backbones can tunnel packets without ticking down inner TTLs, hiding entire regional networks in one leap.\n- **Money beats maps.** [[bgp|BGP]] follows business contracts (customers first, free peers second, paid transit last), not geography—traffic happily detours far off a straight line to save a carrier money. Mapping hops to their [[asn|ASN]] reveals roughly where one network hands you off to the next (boundary link IPs can belong to either side, so the border may look off by one hop).",
      ],
    },
    {
      title: "Go trace your own route",
      body: [
        "Fire `traceroute -n 1.1.1.1` (`tracert -d 1.1.1.1` on Windows) and drop the output into Scans. Count the hops, spot your home router’s private IP at hop 1, check for a `100.64/10` CGNAT hop right behind it, verify whether any latency jump actually sticks to the end, and watch where your ISP hands you off to the wider net. Then trace a host overseas and compare.",
        "One last tie back to Lesson 1: Path MTU Discovery rides on this exact same ICMP machinery. Blanket-blocking ICMP doesn’t just blind traceroute—it kills the “Packet Too Big” alerts that keep full-size packets alive. Now you’ve got the whole stack in your head, from raw Ethernet frames to global routing. Go poke at your own wire.",
      ],
      show: { kind: "path", params: { scan: "sample-path" } },
      tryIt: {
        body: [
          "Map your own path: open Scans, grab the traceroute command for your OS, and drop the output into the Path pane.",
        ],
        open: { kind: "scans", params: {} },
      },
    },
  ],
  check: [
    {
      q: "Hop 6 shows 180 ms and 30% loss, while hops 7–11 sit at 25 ms with 0% loss. Is hop 6 broken?",
      a: [
        "Almost certainly not. That router is deprioritizing or rate-limiting ICMP replies on its slow-path CPU while forwarding real traffic at line rate. Real problems carry all the way to the destination.",
      ],
    },
    {
      q: "How does Unix UDP traceroute know it reached the target, versus Windows `tracert`?",
      a: [
        "Unix probes an unused high UDP port, so the target replies with ICMP Port Unreachable instead of Time Exceeded. Windows fires ICMP Echo Requests and stops on the Echo Reply.",
      ],
    },
    {
      q: "Right behind your home router, hop 2 answers from `100.64.12.1`. What did you just catch?",
      a: [
        "Almost certainly ISP carrier-grade NAT—`100.64.0.0/10` (RFC 6598) is the shared address block reserved specifically for CGNAT.",
      ],
    },
  ],
};
