/**
 * Lesson 6: latency under load. Builds on TCP's congestion control: a loss-based sender fills whatever buffer sits
 * at the bottleneck, and what a speed test reports hides it. Ends with the fix and how to read a result.
 */
import type { Lesson } from "../types";

export const bufferbloat: Lesson = {
  id: "bufferbloat",
  title: "Bufferbloat: why fast pipes lag",
  promise:
    "See why a 500-meg link freezes your calls during an upload, measure the queue behind it, and kill it.",
  minutes: 12,
  steps: [
    {
      title: "Bandwidth isn’t responsiveness",
      body: [
        "Ever pay for a 500-meg line and still watch your voice call turn into static the second somebody kicks off an upload? Welcome to one of the biggest headaches in home networking.",
        "ISPs love selling **throughput**—big megabit numbers measured on an empty line. Your voice calls, multiplayer games, and SSH terminals barely care. They live on **latency**, specifically latency *while somebody else on your LAN is pushing traffic*. A line can score 500 Mbit/s on a speed test and still slap two full seconds of lag onto your session the moment a cloud backup starts.",
        "Raw speed and responsiveness have almost nothing to do with each other, which is why paying for a faster ISP tier rarely fixes a sluggish connection. Jim Gettys gave this bug a name back in 2010: [[bufferbloat]].",
      ],
      show: { kind: "connection", params: {} },
    },
    {
      title: "Where the traffic jam builds",
      body: [
        "Every path has a **bottleneck**, the narrowest link along the route—usually the drop between your house and your ISP. When packets hit that choke point faster than it can clock them out, they pile up in RAM. Small buffers help by absorbing quick bursts. Giant, unmanaged buffers wreck latency, because every packet entering the back waits for every single byte stacked ahead of it:",
        "```\nqueue delay = bytes queued ÷ link rate\n256 KB ÷ 10 Mbit/s = 262,144 × 8 ÷ 10,000,000 ≈ 210 ms\n```",
        "RAM got cheap and hardware makers never got punished for deep queues, so modems and routers shipped with buffers sized for gigabit bursts and ended up running on 10-meg uplinks. Cable modems holding a full second of packets were everywhere. Fill that buffer and your crisp 20 ms link turns into a 1.2-second crawl.",
      ],
    },
    {
      title: "Who fills the buffer? TCP itself",
      body: [
        "Remember how [[cubic|CUBIC]] and Reno work from Lesson 5? They keep pushing until packets drop, and only back off afterward. A loss-based sender can’t find the bottleneck without stuffing whatever buffer sits there until it overflows. When that buffer is deep, every packet stuck behind a bulk upload pays the full wait—DNS queries, voice UDP frames, even the tiny TCP ACKs trying to keep your downloads moving.",
        "Worse, the queue stays parked there. After a drop, CUBIC trims its window only to 70%, which inside a bloated modem still leaves most of the backlog sitting in RAM. Your ping doesn’t spike and recover; it pins near the ceiling for the entire upload.",
        "[[bbr|BBR]] tries to dodge this by pacing near one [[bdp]] in flight instead of filling buffers full. Still, your machine picks the upload algorithm, remote servers pick the download algorithm, and your modem’s buffer sits right in the middle either way.",
      ],
    },
    {
      title: "Why standard speed tests lie to you",
      body: [
        "Classic speed tests check an idle ping, then blast throughput separately. They never ask the question that actually hurts: what happens to your ping *during* the flood? That shiny score flatters your ISP while hiding why your calls keep cutting out.",
        "Measure **working latency** instead: [[rtt]] while the link is saturated in each direction, compared against idle RTT. Waveform’s bufferbloat test and Cloudflare’s speed test both report loaded latency; `flent`’s RRUL suite handles serious lab runs; and macOS ships with `networkQuality`, which prints **RPM** (round trips per minute: `60,000 ÷ RTT in ms`, so 100 ms equals 600 RPM) right alongside throughput.",
        "The Connection pane measures what a browser can see directly: your RTT before and during a live transfer to Cloudflare.",
      ],
      show: { kind: "connection", params: {} },
      tryIt: {
        body: [
          "Run the Connection test twice: once on a quiet LAN, and once while pushing a heavy upload (cloud backup, big file transfer, or video call). Subtract idle from loaded latency—on wired Ethernet, almost every extra millisecond you see is bufferbloat.",
        ],
        open: { kind: "connection", params: {} },
      },
    },
    {
      title: "Reading the damage",
      body: [
        "Skip the baseline for a second and stare at the **jump** from idle to loaded. Under ~30 ms of extra delay is clean; 30–100 ms starts feeling muddy in games and calls; over 100 ms hurts; hundreds of ms or full seconds is severe bloat. For voice, ITU-T G.114 budgets 150 ms *total* one-way delay, so one 200 ms queue spends the entire budget on its own.",
        "Check which direction bloats. **Upload** bloat is the #1 culprit because home uplinks are skinny and modem queues are deep. **Download** bloat builds inside your ISP’s gear—you can’t tune their box, though you *can* pull the bottleneck back onto your own router (next step).",
        "Watch jitter too, the swing in latency from packet to packet. Steady queues just feel laggy; competing flows churning a deep buffer create wild jitter that breaks up live audio even when the average looks fine.",
      ],
      show: { kind: "connection", params: {} },
    },
    {
      title: "The cure: smart queues on your own router",
      body: [
        "Killing bufferbloat takes two weapons, both running on your router. First is [[aqm|Active Queue Management]]: stop letting queues swell for seconds and drop or mark packets *early*, on purpose, so TCP eases off while the buffer stays razor-thin. **CoDel** (RFC 8289) watches how long packets actually linger and starts trimming whenever minimum delay stays above 5 ms for 100 ms. **PIE** is its cousin mandated in DOCSIS 3.1 cable modems.",
        "Second is **flow queueing**: give each flow its own lane and serve lanes round-robin, so a 40 GB backup never traps a DNS lookup or voice frame behind it. [[fq-codel|fq_codel]] (RFC 8290) blends both and ships as Linux’s default. [[cake|CAKE]] adds a built-in shaper, per-host fairness, and link-overhead math (OpenWrt’s SQM and modern routers), making it the best fix for home lines.",
        "To tame *downloads* too, cap your router’s shaper at **85–95% of your clean line rate**. You deliberately move the bottleneck off your ISP’s dumb buffer and onto your router’s smart queue. Your router marks or drops early, remote servers ease off, and the ISP’s queue stays mostly empty. You trade a few percent off your top speed-test number for a link that stays dead-flat under load. With [[ecn|ECN]] on both ends, the router signals congestion without dropping a single packet.",
      ],
    },
    {
      title: "What to do about it",
      body: [
        "- Measure idle vs. loaded latency in both directions first.\n- Look for SQM, CAKE, or “Smart Queue” in your router, turn it on near 90% of a clean speed test, and run the numbers again.\n- Router doesn’t have it? Upgrading to a box that runs CAKE or fq_codel does more for calls and games than almost any ISP plan upgrade.\n- Where the ISP’s own modem is bloated and won’t let you shape cleanly (common on locked-down cable and fixed wireless), push for bridge mode or find a better provider.\n- Stop throwing money at raw megabits expecting lag to vanish. Faster links drain the same oversized buffer quicker, sure, but loss-based TCP will happily fill it right back up.",
      ],
    },
  ],
  check: [
    {
      q: "Your cable modem packs a 512 KB upload buffer onto a 20 Mbit/s uplink. How much lag can a full queue tack onto your traffic?",
      a: [
        "`524,288 × 8 ÷ 20,000,000` ≈ **210 ms**. Cut that uplink to 10 Mbit/s and the added delay doubles to 420 ms.",
      ],
    },
    {
      q: "Why does loss-based congestion control trigger bufferbloat, and why does the lag stay pinned instead of clearing?",
      a: [
        "Senders like CUBIC keep pushing until the buffer overflows and drops a packet, deliberately filling whatever queue exists. After a drop, they trim their window only part way (70% for CUBIC), leaving a standing backlog parked in RAM for the whole transfer.",
      ],
    },
    {
      q: "Why cap your SQM shaper at ~90% of line speed instead of 100%?",
      a: [
        "So your router owns the bottleneck—where AQM keeps the queue short—instead of your ISP’s buffer, which you can’t control. At 100%, packets still pile up upstream.",
      ],
    },
  ],
};
