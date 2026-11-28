/**
 * The commands that make a scan, per operating system and per kind of scan. Each kind has a way that needs nothing
 * the OS does not ship, and some have a thorough way that needs a tool installed first. Every command is one line
 * the person copies and runs as is: where it needs their subnet, the line works it out itself (macOS, Linux) or the
 * note says exactly what to change (Windows).
 *
 * Checked on macOS 26 (system_profiler, arp, traceroute; nmap 7.99 and mtr 0.96 from Homebrew) and Ubuntu 24.04
 * (iproute2, traceroute, mtr-tiny, nmap). The outputs were read back through the parsers in detect.ts.
 */
import type { ScanKind } from "./types";

export type Os = "macos" | "windows" | "linux";

/** One way to make a scan. */
export interface ScanWay {
  command: string;
  /** What it needs beyond the OS: run once, before the command. */
  install?: { command: string; label?: string } | { href: string; label: string };
  /** It asks for the password (sudo) or an Administrator terminal. */
  admin?: boolean;
  /** What to know, in a sentence or two. */
  note?: string;
}

export interface ScanCommand {
  kind: ScanKind;
  /** What it shows, in one line. */
  what: string;
  /** Needs nothing the OS does not ship. */
  builtIn: ScanWay;
  /** Sees more, and needs a tool. */
  thorough?: ScanWay & { gain: string; tool: string };
}

export const OS_LABEL: Record<Os, string> = { macos: "macOS", windows: "Windows", linux: "Linux" };

const MTR_GAIN = "Loss and jitter at every hop, from ten probes each. Takes about ten seconds.";
const NMAP_GAIN =
  "Asks every address on your subnet, so it finds devices that have been quiet, with their MACs.";

export const COMMANDS: Record<Os, ScanCommand[]> = {
  macos: [
    {
      kind: "wifi",
      what: "Every network your Mac can hear: channel, width, signal and noise.",
      builtIn: {
        command: "system_profiler SPAirPortDataType -json",
        note: "Names show as `<redacted>`: macOS only reveals them to an app with Location Services, and on macOS 26 a terminal cannot get it. Channels, signal and the channels your Mac may use come through either way, and they are all the channel map needs.",
      },
    },
    {
      kind: "devices",
      what: "The devices this Mac has talked to lately: its ARP cache.",
      builtIn: { command: "arp -a" },
      thorough: {
        tool: "nmap",
        gain: NMAP_GAIN,
        command: 'sudo nmap -sn -oX - "$(ipconfig getifaddr en0 || ipconfig getifaddr en1)/24"',
        install: { command: "brew install nmap" },
        admin: true,
        note: "The `$(…)` part fills in your Mac's address, and `/24` widens it to the subnet. `sudo` lets nmap use ARP; without it nmap finds fewer devices and no MACs.",
      },
    },
    {
      kind: "path",
      what: "Each router between you and a site, with three round-trip times each.",
      builtIn: { command: "traceroute example.com" },
      thorough: {
        tool: "mtr",
        gain: MTR_GAIN,
        command: "sudo mtr --report -c 10 example.com",
        install: { command: "brew install mtr" },
        admin: true,
        note: "On macOS mtr can only send its probes as root, so without `sudo` it stops with “Failure to open IPv4 sockets”.",
      },
    },
  ],
  windows: [
    {
      kind: "wifi",
      what: "Every network and access point: signal, radio type, band and channel.",
      builtIn: {
        command: "netsh wlan show networks mode=bssid",
        note: "Windows 11 lists networks only when Location is on (Settings › Privacy & security › Location). It reports signal as a percentage and no channel width, so the map marks the width as a guess.",
      },
    },
    {
      kind: "devices",
      what: "The devices this PC has talked to lately: its ARP cache.",
      builtIn: {
        command: "arp -a",
        note: "Each network adapter is listed separately, virtual ones included.",
      },
      thorough: {
        tool: "nmap",
        gain: NMAP_GAIN,
        command: "nmap -sn -oX - 192.168.1.0/24",
        install: {
          href: "https://nmap.org/download.html#windows",
          label: "Get the installer at nmap.org",
        },
        admin: true,
        note: "Change `192.168.1.0/24` to your subnet: if `ipconfig` shows your IPv4 address as 192.168.0.23, it is `192.168.0.0/24`. Without Administrator rights it reports no MACs.",
      },
    },
    {
      kind: "path",
      what: "Each router between you and a site, with three round-trip times each.",
      builtIn: { command: "tracert example.com" },
    },
  ],
  linux: [
    {
      kind: "wifi",
      what: "Every network and access point: channel, frequency, rate, signal and security.",
      builtIn: {
        command: "nmcli -f IN-USE,SSID,BSSID,CHAN,FREQ,RATE,SIGNAL,SECURITY dev wifi list",
        note: "Needs NetworkManager. It reports signal as a 0 to 100 quality and no channel width, so the map marks the width as a guess.",
      },
    },
    {
      kind: "devices",
      what: "The devices this machine has talked to lately: its neighbour cache.",
      builtIn: { command: "ip neigh" },
      thorough: {
        tool: "nmap",
        gain: NMAP_GAIN,
        command: "sudo nmap -sn -oX - \"$(hostname -I | cut -d' ' -f1)/24\"",
        install: { command: "sudo apt install nmap", label: "Debian, Ubuntu" },
        admin: true,
        note: "The `$(…)` part fills in your first address, and `/24` widens it to the subnet. `sudo` lets nmap use ARP; without it nmap finds fewer devices and no MACs.",
      },
    },
    {
      kind: "path",
      what: "Each router between you and a site, with three round-trip times each.",
      builtIn: {
        command: "traceroute example.com",
        note: "Some distributions leave it out: `sudo apt install traceroute` adds it on Debian and Ubuntu.",
      },
      thorough: {
        tool: "mtr",
        gain: MTR_GAIN,
        command: "mtr --report -c 10 example.com",
        install: { command: "sudo apt install mtr-tiny", label: "Debian, Ubuntu" },
      },
    },
  ],
};

/** The best guess of the visitor's OS from the browser, for the picker's first choice. */
export function guessOs(userAgent: string): Os {
  if (/Windows/i.test(userAgent)) return "windows";
  if (/Linux|X11/i.test(userAgent) && !/Android/i.test(userAgent)) return "linux";
  return "macos";
}
