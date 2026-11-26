/**
 * The model behind the Devices pane's subnet map: which /24 the table is about, which address each entry sits at,
 * what kind of entry each is, how a MAC address reads (maker, device, and the two flag bits in its first byte), and
 * how the keys step from entry to entry. Pure functions of the analysed rows, tested beside them.
 *
 * The map is the subnet's address space as it really is, so where an entry sits is its address: nothing on it needs
 * a disclaimer. Entries outside the subnet (multicast groups, other networks, IPv6) sit in a lane of their own.
 */
import { isHost, type DeviceRow } from "#src/scans/devices-analysis.ts";
import { ipv4Octets } from "#src/scans/net.ts";

export type EntryKind = "router" | "host" | "private" | "silent" | "group";

export const KINDS: EntryKind[] = ["router", "host", "private", "silent", "group"];

/** One entry's kind, as the readout names it. */
export const KIND_LABEL: Record<EntryKind, string> = {
  router: "Router",
  host: "Host",
  private: "Private MAC",
  silent: "No reply",
  group: "Group address",
};

/** A kind, as the legend counts it. */
export const KIND_PLURAL: Record<EntryKind, string> = {
  router: "Router",
  host: "Hosts",
  private: "Private MACs",
  silent: "No reply",
  group: "Group addresses",
};

/** The one entry the table says, or guesses, is the router. */
export const routerOf = (rows: readonly DeviceRow[]): DeviceRow | undefined =>
  rows.find((r) => r.roles.includes("gateway")) ??
  rows.find((r) => r.roles.includes("likely-gateway"));

export function kindOf(r: DeviceRow, router?: DeviceRow): EntryKind {
  if (r === router) return "router";
  if (!isHost(r)) return "group";
  if (r.roles.includes("incomplete")) return "silent";
  return r.randomised ? "private" : "host";
}

export interface Entry {
  row: DeviceRow;
  kind: EntryKind;
  /** The last octet, for an entry on the map; undefined for one in the outside lane. */
  octet?: number;
}

export interface SubnetMap {
  /** The first three octets of the subnet on the map ("192.168.1"); undefined when no entry is an IPv4 host. */
  prefix?: string;
  /** Each of the 256 addresses' entry, by last octet. */
  cells: (Entry | undefined)[];
  /** Entries outside the map, in the table's order: multicast groups, other subnets, IPv6, a second entry for an address. */
  outside: Entry[];
  /** Every entry, in the order the keys step through them: the map by address, then the lane. */
  order: Entry[];
  router?: DeviceRow;
}

const prefixOf = (ip: string): string | undefined => {
  const o = ipv4Octets(ip);
  return o ? `${o[0]}.${o[1]}.${o[2]}` : undefined;
};

/**
 * The /24 the table is about: the router's, or else the one most of its IPv4 hosts share. An ARP table holds one
 * subnet (ARP doesn't cross a router), so this is nearly always the only one there.
 */
export function subnetOf(rows: readonly DeviceRow[], router?: DeviceRow): string | undefined {
  const own = router ? prefixOf(router.ip) : undefined;
  if (own) return own;
  const tally = new Map<string, number>();
  for (const r of rows) {
    if (!isHost(r)) continue;
    const p = prefixOf(r.ip);
    if (p) tally.set(p, (tally.get(p) ?? 0) + 1);
  }
  let best: string | undefined;
  for (const [p, n] of tally) if (!best || n > (tally.get(best) ?? 0)) best = p;
  return best;
}

export function subnetMap(rows: readonly DeviceRow[]): SubnetMap {
  const router = routerOf(rows);
  const prefix = subnetOf(rows, router);
  const cells: (Entry | undefined)[] = Array.from({ length: 256 }, () => undefined);
  const outside: Entry[] = [];
  for (const row of rows) {
    const kind = kindOf(row, router);
    const o = ipv4Octets(row.ip);
    const octet = o && prefix && `${o[0]}.${o[1]}.${o[2]}` === prefix ? o[3] : undefined;
    if (octet !== undefined && !cells[octet]) cells[octet] = { row, kind, octet };
    else outside.push({ row, kind });
  }
  const order = [...cells.filter((c): c is Entry => !!c), ...outside];
  return { prefix, cells, outside, order, router };
}

/** The entry `dir` steps from `id` among `order`, wrapping round; the first (or last) when nothing is chosen. */
export function stepEntry(
  order: readonly Entry[],
  id: string | undefined,
  dir: number,
): Entry | undefined {
  if (!order.length) return undefined;
  const i = order.findIndex((e) => e.row.id === id);
  if (i < 0) return dir < 0 ? order.at(-1) : order[0];
  return order[(i + dir + order.length) % order.length];
}

/**
 * The entry a row up or down from `id`, on a map `cols` wide: the nearest one in the next row that has any, by
 * column. From the lane, up goes to the map's last row with entries; down from the map's last row goes to the lane.
 */
export function stepRow(
  order: readonly Entry[],
  id: string | undefined,
  dir: number,
  cols: number,
): Entry | undefined {
  const here = order.find((e) => e.row.id === id);
  if (!here) return stepEntry(order, id, dir);
  const onMap = order.filter((e) => e.octet !== undefined);
  const lane = order.filter((e) => e.octet === undefined);
  const rowOf = (e: Entry) => Math.floor((e.octet ?? 0) / cols);
  const colOf = (e: Entry) => (e.octet ?? 0) % cols;
  const nearest = (list: Entry[], col: number) =>
    list.reduce<Entry | undefined>(
      (best, e) => (!best || Math.abs(colOf(e) - col) < Math.abs(colOf(best) - col) ? e : best),
      undefined,
    );
  if (here.octet === undefined) {
    if (dir > 0) return here;
    const last = onMap.at(-1);
    return last
      ? nearest(
          onMap.filter((e) => rowOf(e) === rowOf(last)),
          0,
        )
      : here;
  }
  const r = rowOf(here);
  const rows = [...new Set(onMap.map(rowOf))];
  const next = dir > 0 ? rows.find((x) => x > r) : rows.findLast((x) => x < r);
  if (next === undefined) return dir > 0 ? (lane[0] ?? here) : here;
  return nearest(
    onMap.filter((e) => rowOf(e) === next),
    colOf(here),
  );
}

/* ---- MAC addresses ---- */

export interface MacParts {
  bytes: string[];
  /** The first byte's lowest bit: the frame is for a group, not one device. */
  group: boolean;
  /** The first byte's second-lowest bit: the address was made up locally, not assigned by a maker. */
  local: boolean;
  /** The first byte, as eight bits. */
  bits: string;
}

export function macParts(mac: string | undefined): MacParts | undefined {
  const bytes = mac?.toLowerCase().split(/[:-]/);
  if (!bytes || bytes.length !== 6 || bytes.some((b) => !/^[0-9a-f]{2}$/.test(b))) return undefined;
  const first = parseInt(bytes[0] ?? "0", 16);
  return {
    bytes,
    group: (first & 1) !== 0,
    local: (first & 2) !== 0,
    bits: first.toString(2).padStart(8, "0"),
  };
}

/* ---- What an entry, or an empty address, is ---- */

/** Multicast groups a home network is full of, by address. */
const GROUPS: Record<string, { name: string; what: string }> = {
  "224.0.0.1": { name: "All hosts", what: "Every device on the network listens here." },
  "224.0.0.2": { name: "All routers", what: "Every router on the network listens here." },
  "224.0.0.22": {
    name: "IGMP",
    what: "Devices tell the router which groups they want to hear.",
  },
  "224.0.0.251": {
    name: "mDNS",
    what: "Devices announce names like macbook.local here, and find printers and speakers.",
  },
  "224.0.0.252": { name: "LLMNR", what: "Windows asks nearby machines for names here." },
  "239.255.255.250": {
    name: "SSDP",
    what: "UPnP devices (TVs, consoles, speakers) announce themselves and are discovered here.",
  },
};

export const groupName = (ip: string): string | undefined => GROUPS[ip]?.name;

/** An entry's heading: its name, else its group's or maker's, else what kind of entry it is. */
export function entryTitle(e: Entry): string {
  const r = e.row;
  if (r.host) return r.host;
  if (r.roles.includes("broadcast")) return "Broadcast";
  if (e.kind === "group") return groupName(r.ip) ?? "Multicast group";
  if (e.kind === "router") return "Router";
  if (e.kind === "silent") return "No reply";
  if (e.kind === "private") return "Private MAC";
  return r.vendor ?? "Unknown maker";
}

/** One or two sentences on what the entry is. */
export function entryGloss(e: Entry): string {
  const r = e.row;
  if (r.roles.includes("broadcast"))
    return "The subnet's broadcast address: a frame sent here reaches every device on it. An address, not a device.";
  if (e.kind === "group") {
    const g = GROUPS[r.ip];
    return `A multicast group: devices join it to hear one kind of traffic. An address, not a device.${g ? ` ${g.what}` : ""}`;
  }
  if (r.roles.includes("gateway"))
    return "Your router, confirmed by the first hop of a traceroute: traffic for anywhere off this network goes through it.";
  if (r.roles.includes("likely-gateway"))
    return "Probably your router: .1 and .254 are where routers usually sit. Load a traceroute to confirm it.";
  if (e.kind === "silent")
    return "This machine asked who has the address and nothing answered: the device is off, asleep or gone.";
  if (e.kind === "private")
    return "A device that made up its own MAC address, so there is no maker to look up. Phones and laptops do this on each Wi-Fi network so they cannot be followed between them.";
  if (r.moduleMaker)
    return `${r.vendor} makes the Wi-Fi chip, not the product: this is likely a smart plug, a bulb or another small gadget.`;
  return r.vendor
    ? `A device that answered. Its MAC's first three bytes are registered to ${r.vendor}.`
    : "A device that answered. Its MAC's first three bytes are not in the vendor table.";
}

/** What an address with no entry is, on a /24. */
export function emptyGloss(octet: number): { title: string; gloss: string } {
  if (octet === 0)
    return {
      title: "Network address",
      gloss: "The subnet's own name. On a /24, no device uses it.",
    };
  if (octet === 255)
    return {
      title: "Broadcast address",
      gloss: "Frames sent here reach every device. Not in this table, but always there.",
    };
  return {
    title: "Dark address",
    gloss:
      "Not in the table: nothing is there, or whatever is there has not talked to this machine lately.",
  };
}
