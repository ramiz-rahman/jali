/**
 * Lesson 2: Wi-Fi as a shared radio channel: bands, channels, widths, DFS, signal and noise, airtime. It ends on
 * the reader's own scan, because the sample data is only there to learn to read the picture.
 */
import type { Lesson } from "../types";

export const wifi: Lesson = {
  id: "wifi",
  title: "Wi-Fi: channels, signal, and airtime",
  promise:
    "Read a radio scan, claim a clean channel on purpose, and see why five bars can still crawl.",
  minutes: 15,
  steps: [
    {
      title: "Three bands, three trade-offs",
      body: [
        "Alright, you can read headers on copper. Now let’s talk about the air, because Wi-Fi is where half the connections on the street go to choke.",
        "Wi-Fi runs on three unlicensed [[wifi-band|radio bands]]. **2.4 GHz** (2400–2483.5 MHz) punches through concrete best, which is why everyone’s crowded onto it—83.5 MHz shared with neighboring APs, Bluetooth, Zigbee, baby monitors, and leaking microwaves. **5 GHz** opens up about 650 MHz in the US with way more clean lanes, trading away wall reach. **6 GHz** (5925–7125 MHz in the US, 1200 MHz wide) lets Wi-Fi 6E and 7 gear in only, keeping old slow devices out while power rules stay polite around licensed incumbents like fixed microwave links.",
        "Don’t let the marketing generation names trip you up; they’re just labels for IEEE amendments. Wi-Fi 4 is 802.11n, 5 is 802.11ac (5 GHz only), 6 is 802.11ax, 6E is 802.11ax in 6 GHz, and 7 is 802.11be.",
        "I dropped a **synthetic sample scan** into the lab—a jammed 2.4 GHz band, a cleaner 5 GHz band, and one lone 6 GHz AP. Learn how to read the picture here, then you’ll dump your own airwaves at the end.",
      ],
      show: { kind: "wifi", params: { scan: "sample-wifi" } },
    },
    {
      title: "2.4 GHz: why 1, 6, and 11 are the only clean lanes",
      body: [
        "Look at 2.4 GHz and you’ll see why apartments turn into radio soup. Channels 1 through 13 (plus 14 in Japan for old 802.11b) are spaced just **5 MHz apart**, even though a Wi-Fi signal is 20 MHz wide (22 MHz on 802.11b). Park on channel 3 and you bleed across 1, 2, 4, 5, 6, and 7. In the Americas, only **1, 6, and 11** stay clear of each other; where channel 13 is legal, people sometimes run 1/5/9/13 with slight overlap.",
        "So don’t try to outsmart the crowd by picking channel 4 or 8 “between” your neighbors. Two APs on the *same* channel decode each other’s headers and take turns cleanly—[[co-channel]] interference, shared airtime, low collisions. Two APs on *overlapping* channels hear only garbled static from each other, back off only when energy detection trips near −62 dBm, and otherwise talk straight over each other’s frames ([[adjacent-channel]] interference). Sharing one lane beats straddling two every time.",
        "Keep 2.4 GHz locked to 20 MHz wide. A 40 MHz channel grabs two of the three lanes, and 802.11n’s coexistence rules drop it straight back to 20 MHz the second it hears an overlapping neighbor—which in any real city is always.",
      ],
      show: { kind: "wifi", params: { scan: "sample-wifi" } },
    },
    {
      title: "Channel width: speed you pay for twice",
      body: [
        "Want higher peak speeds? Crank up [[channel-width]]: 20, 40, 80, 160 MHz, up to 320 in Wi-Fi 7. Just know it bills you twice. First, a wider slice scoops up more background static—thermal noise jumps **3 dB every time you double width** (roughly −101 dBm at 20 MHz, −95 dBm at 80 MHz). Second, you cut the number of clean channels in half.",
        "In the US, 5 GHz gives you 25 channels at 20 MHz. Bundle those up and you’re down to six 80 MHz lanes and only two 160 MHz lanes (plus a third 80 and 160 if your gear supports the newer U-NII-4 channels 169–177). Fill a block with 80 MHz routers and overlap is guaranteed. Worse, overlapping wide channels with different primary 20 MHz lanes burn extra air, because a wide AP transmits at full width only when every subchannel is quiet and drops narrower when one is busy. Run 40 or 80 MHz at home; leave 160 MHz for empty test rooms.",
      ],
      show: { kind: "wifi", params: { scan: "sample-wifi" } },
    },
    {
      title: "5 GHz and DFS: paying the radar tax",
      body: [
        "The 5 GHz band splits into four blocks: UNII-1 (36–48), UNII-2A (52–64), UNII-2C (100–144), and UNII-3 (149–165). Those middle two blocks belong to weather and military radar first. Put an AP there and it has to obey [[dfs]]: listen in dead silence for 60 seconds before transmitting (up to 10 minutes on certain European weather-radar channels), and if it hears a radar pulse, clear out within 10 seconds and stay dark on that channel for 30 minutes.",
        "Because most home routers duck DFS channels, they’re often the *cleanest* lanes in the building—and the flakiest. Leave a router on “auto” near an airport, it catches a radar sweep, jumps to another DFS lane, and everybody drops offline for a full minute while it listens. Getting weird dropouts out of nowhere? Check if you’re sitting in DFS.",
        "Want zero radar surprises? Stick to non-DFS space: 36–48 or 149–165. Just note 149–165 has US quirks (channel 165 can’t form an 80 MHz block without U-NII-4 channels 169–177), and rules change outside the US.",
      ],
      show: { kind: "wifi", params: { scan: "sample-wifi" } },
    },
    {
      title: "6 GHz: wide open, short leash",
      body: [
        "In the US, 6 GHz opens up 59 channels at 20 MHz—29 at 40 MHz, 14 at 80, and 7 at 160. Because only Wi-Fi 6E and 7 devices can even see it, there are zero ancient slow clients dragging down the clock, no 2.4-style 1 Mbit/s beacons clogging the air, and WPA3 (or Enhanced Open) is mandatory. Every millisecond of airtime works harder.",
        "The catch is physics. Higher frequencies die faster in walls, and indoor power limits keep transmitters on a short leash (low-power indoor, or standard power under automated frequency coordination), so one 6 GHz AP covers less floor space than 5 GHz.",
        "Point 6 GHz at the gear sitting close to your AP that wants raw, uncontested speed: your desk laptop, a workstation, a headset. Look at the sample scan—one lone 6 GHz network in wide-open air. Most neighborhoods still look just like that right now.",
      ],
      show: { kind: "wifi", params: { scan: "sample-wifi" } },
    },
    {
      title: "dBm, signal, and the noise floor",
      body: [
        "Radio power lives in [[dbm]] (decibels relative to 1 milliwatt), and the scale is logarithmic: **+3 dB doubles power, +10 dB multiplies it by ten**. Around −30 dBm means you’re right beside the AP, −50 is solid, −67 is the usual floor for clean voice and video calls, −70 still works, −80 is barely hanging on, and −90 is dead air. What your OS shows you is [[rssi]], a vendor-scaled reading of how loud that AP hits your antenna.",
        "Loudness alone doesn’t get you speed; [[snr]] does—signal minus the [[noise-floor]]. Pull a −60 dBm signal over a −95 dBm floor and you’ve got 35 dB of SNR, plenty to fly. Walk into a loud apartment tower where the floor climbs to −85 dBm and that exact same −60 signal shrinks to 25 dB. Rough targets: 30–35 dB or higher gets you top [[mcs|modulations]] (1024-QAM, with Wi-Fi 7’s 4096-QAM asking for more), 15–25 dB holds good speeds, and below 10 dB you’re crawling on the slowest survival rates.",
        "A loud signal in a noisy room loses to a moderate signal in quiet air. That’s why −65 dBm on empty 6 GHz regularly smokes −45 dBm drowning in 2.4 GHz static.",
      ],
      show: { kind: "wifi", params: { scan: "sample-wifi" } },
    },
    {
      title: "Airtime: the one resource everyone fights over",
      body: [
        "Wi-Fi is half-duplex and listen-before-talk (CSMA/CA). On any channel, one radio gets the air at a time (Wi-Fi 6 OFDMA lets an AP split one turn across a few clients), and every other device in earshot waits. Forget the giant megabit number printed on the router box; **[[airtime]]** is what you’re really fighting over. One phone down the hall transmitting at a low [[mcs|rate]] takes ten times longer to send a 1500-byte frame than your laptop beside the AP, dragging the whole channel down with it (the 2003 “performance anomaly,” still alive today).",
        "Beacon chatter quietly drains airtime too. Every SSID your router broadcasts sends a beacon about ten times a second (every 102.4 ms) at the lowest basic rate. Run five SSIDs on 2.4 GHz with a 1 Mbit/s basic rate and you burn a tenth of the channel doing nothing. Kill extra SSIDs and turn off ancient low rates.",
        "And your neighbors’ encrypted streams pull from the exact same clock. You can’t read a byte of their video stream, yet their packets still lock your radio off the air.",
      ],
      show: { kind: "wifi", params: { scan: "sample-wifi" } },
    },
    {
      title: "Don’t trust the bars",
      body: [
        "Signal bars lie to you. They come from [[rssi]] alone, mapped onto whatever scale your OS vendor picked. Bars know nothing about the noise floor, how crowded the channel is, which band you’re on, what width you negotiated, or whether the AP’s own uplink is crawling. You can stare at five full bars at −40 dBm on a 2.4 GHz lane packed with ten neighbors and watch pages crawl, while three bars on an empty 6 GHz lane fly.",
        "Read real telemetry instead: SNR, channel utilization, neighbor overlap, and the actual MCS rate and width your machine negotiated. Your OS hides it one click away—on macOS, hold Option and click the Wi-Fi icon to pull live RSSI, noise, channel, and TX rate.",
      ],
      tryIt: {
        body: [
          "Your turn to scan the airwaves. Open Scans, copy the one-liner for your OS, paste the output back in, and check your real channels, widths, and overlap in the Wi-Fi pane. Find your own SSID and count how many neighbors share its lane.",
        ],
        open: { kind: "scans", params: {} },
      },
    },
  ],
  check: [
    {
      q: "Your scan spots 2.4 GHz networks on channels 1, 4, 8, and 11. Which pairs are wrecking each other’s frames, and how do you clean up the map?",
      a: [
        "1 and 4 overlap (15 MHz apart for a 20–22 MHz signal), 8 and 11 overlap the same way, and 4 and 8 clip each other too. Move everyone onto 1, 6, or 11 so radios take turns cleanly (co-channel) instead of colliding blindly with adjacent-channel noise.",
      ],
    },
    {
      q: "You’re reading −58 dBm signal and −92 dBm noise. What’s your SNR, and what happens if you double the channel width?",
      a: [
        "SNR = −58 − (−92) = **34 dB**. Double the width and the noise floor rises about 3 dB, pulling SNR down to roughly 31 dB at the same TX power—still strong, though enough to knock a marginal link down a modulation step.",
      ],
    },
    {
      q: "Why are DFS channels both the quietest lanes on 5 GHz and a common cause of sudden dropouts?",
      a: [
        "Most consumer routers avoid them, leaving them empty. The catch is that an AP has to listen silently for 60 seconds before transmitting and vacate within 10 seconds if it detects radar, knocking clients offline without warning.",
      ],
    },
  ],
};
