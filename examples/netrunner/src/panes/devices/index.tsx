/**
 * The devices a scan found: address, hardware address, vendor from the OUI, and what each entry is (the gateway,
 * a phone using a private address, a multicast group). It says what an ARP table can and cannot see, since the
 * most common mistake is reading it as "every device on the network".
 */
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useCommands, usePaneState } from "jali-layout/react";
import { Network } from "lucide-react";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Collapsible } from "#src/vendor/cyberspec/components/ui/collapsible.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "#src/vendor/cyberspec/components/ui/data-table.tsx";
import { analyseDevices, gatewayFor, type DeviceRow } from "#src/scans/devices-analysis.ts";
import { tableSize } from "#src/scans/oui.ts";
import { pathBeside } from "#src/scans/store.ts";
import { Empty } from "#src/ui/molecules/states.tsx";
import { useWidth } from "#src/ui/lib/use-width.ts";
import { runKey } from "#src/ui/lib/keys.ts";
import { useScans } from "../scan-pane/gate";
import { defineScanPane, type ScanPaneProps } from "../scan-pane";
import { SubnetMapView, type Filter, type Target } from "./map";
import { KIND_PLURAL, KINDS, stepEntry, stepRow, subnetMap, type EntryKind } from "./map-model";
import { DevicesReadout, type PointMode } from "./readout";

const FILTERS: Filter[] = ["all", ...KINDS];
/** Older links said "hosts" for what is now "host". */
const isFilter = (v: unknown): Filter | undefined =>
  v === "hosts" ? "host" : FILTERS.find((f) => f === v);

/** The map's layout: the readout beside it once there is room, and 32 addresses a row once they fit. */
const READOUT = 340;
const GAP = 16;
/** The row labels, the well's padding and the gaps between tiles, beside the tiles themselves. */
const chrome = (cols: number) => 40 + 28 + (cols - 1) * 3;
const fits = (room: number, cols: number, cell: number) => room >= chrome(cols) + cols * cell;

function mapLayout(width: number) {
  const wide = fits(width - READOUT - GAP, 16, 24);
  const room = wide ? width - READOUT - GAP : width;
  const cols = fits(room, 32, 26) ? 32 : 16;
  const cell = Math.max(16, Math.min(wide ? 34 : 28, Math.floor((room - chrome(cols)) / cols)));
  return { wide, cols, cell };
}

const csv = (rows: DeviceRow[]): string =>
  [
    "ip,mac,name,vendor,private_mac,roles",
    ...rows.map((r) =>
      [
        r.ip,
        r.mac ?? "",
        r.host ?? "",
        r.vendor ?? "",
        r.randomised ? "yes" : "",
        r.roles.join(" "),
      ]
        .map((c) => `"${c.replace(/"/g, '""')}"`)
        .join(","),
    ),
  ].join("\n");

/** The badges a row can carry, in the order they show: what the entry is, beside its address and maker. */
const NOTES: {
  when: (r: DeviceRow) => boolean;
  text: string;
  tone: "signal" | "mute" | "flag";
  title?: string;
}[] = [
  {
    when: (r) => r.roles.includes("gateway"),
    text: "Gateway",
    tone: "signal",
    title: "The first hop of a traceroute you loaded: your router",
  },
  {
    when: (r) => r.roles.includes("likely-gateway"),
    text: "Likely gateway",
    tone: "signal",
    title: "A guess: .1 and .254 are where routers usually sit. Load a traceroute to confirm.",
  },
  {
    when: (r) => r.randomised,
    text: "Private MAC",
    tone: "mute",
    title: "Locally administered MAC: made up by the device, not assigned by a vendor",
  },
  { when: (r) => r.roles.includes("multicast"), text: "Multicast", tone: "mute" },
  { when: (r) => r.roles.includes("broadcast"), text: "Broadcast", tone: "mute" },
  {
    when: (r) => r.roles.includes("incomplete"),
    text: "No reply",
    tone: "flag",
    title:
      "ARP asked who has this address and nothing answered: the host is off, asleep or not there",
  },
  {
    when: (r) => r.moduleMaker,
    text: "Module maker",
    tone: "mute",
    title:
      "This vendor makes the Wi-Fi module, not the product: the brand on the box is probably someone else",
  },
];

function Notes({ r }: { r: DeviceRow }) {
  return (
    <span className="dev-notes">
      {NOTES.filter((n) => n.when(r)).map((n) => (
        <Badge key={n.text} tone={n.tone} title={n.title}>
          {n.text}
        </Badge>
      ))}
    </span>
  );
}

function columns(
  withPorts: boolean,
  withLatency: boolean,
  pick: (id: string) => void,
): DataTableColumn<DeviceRow>[] {
  const cols: DataTableColumn<DeviceRow>[] = [
    {
      id: "ip",
      header: "Address",
      rowHeader: true,
      sort: (r) =>
        r.ip
          .split(".")
          .map((o) => o.padStart(3, "0"))
          .join("."),
      cell: (r) => (
        <button
          type="button"
          className="scan-pick mono"
          title="Lock on it on the map"
          onClick={() => pick(r.id)}
        >
          {r.ip || "—"}
        </button>
      ),
    },
    {
      id: "host",
      header: "Name",
      sort: (r) => r.host ?? "~",
      cell: (r) => r.host ?? "—",
    },
    {
      id: "mac",
      header: "MAC",
      sort: (r) => r.mac ?? "~",
      cell: (r) => <span className="mono">{r.mac ?? "—"}</span>,
    },
    {
      id: "vendor",
      header: "Vendor",
      sort: (r) => r.vendor ?? "~",
      cell: (r) =>
        r.vendor ? (
          <span
            title={
              r.vendorSource === "nmap" ? "From nmap's own table" : "From the IEEE OUI registry"
            }
          >
            {r.vendor}
          </span>
        ) : r.randomised ? (
          <span className="dev-muted">None: private MAC</span>
        ) : r.mac ? (
          <span className="dev-muted">Unknown</span>
        ) : (
          "—"
        ),
    },
    { id: "notes", header: "Notes", cell: (r) => <Notes r={r} /> },
  ];
  if (withLatency)
    cols.push({
      id: "rtt",
      header: "RTT",
      numeric: true,
      sort: (r) => r.device.latencyMs ?? 1e9,
      cell: (r) => (r.device.latencyMs !== undefined ? `${r.device.latencyMs.toFixed(1)} ms` : "—"),
    });
  if (withPorts) {
    cols.push({
      id: "ports",
      header: "Open ports",
      cell: (r) =>
        r.device.ports?.length
          ? r.device.ports
              .map((p) => `${p.port}/${p.protocol}${p.service ? ` ${p.service}` : ""}`)
              .join(", ")
          : "—",
    });
  }
  return cols;
}

function DevicesView({ loaded }: ScanPaneProps<"devices">) {
  const all = useScans();
  const [filter, setFilter] = usePaneState<Filter>("filter", "all", {
    parse: isFilter,
  });
  const gateway = gatewayFor(pathBeside(loaded, all));
  const entries = loaded.scan.devices;
  const rows = useMemo(() => analyseDevices(entries, { gateway }), [entries, gateway]);
  const map = useMemo(() => subnetMap(rows), [rows]);
  const counts = Object.fromEntries(
    KINDS.map((k) => [k, map.order.filter((e) => e.kind === k).length]),
  ) as Record<EntryKind, number>;
  const passes = (k: EntryKind) => filter === "all" || filter === k;
  const order = map.order.filter((e) => passes(e.kind));
  const shown = rows.filter((r) => order.some((e) => e.row === r));
  const withPorts = entries.some((d) => d.ports?.length);
  const withLatency = entries.some((d) => d.latencyMs !== undefined);
  const size = tableSize();

  const host = useRef<HTMLDivElement>(null);
  const { wide, cols, cell } = mapLayout(useWidth(host));

  // Pointing scans an address; a click, the keys or the table lock an entry. Leaving the map goes back to the lock.
  const [hover, setHover] = useState<Target | undefined>(undefined);
  const [lockedId, setLockedId] = useState<string | undefined>(undefined);
  const locked = order.find((e) => e.row.id === lockedId);
  const lockedTarget: Target | undefined = locked
    ? { entry: locked, octet: locked.octet }
    : undefined;
  const target = hover ?? lockedTarget;
  const state: PointMode = !target
    ? "idle"
    : !hover || (hover.entry && hover.entry === locked)
      ? "lock"
      : "scan";
  const lock = (id: string | undefined) => {
    setHover(undefined);
    setLockedId(id);
  };
  const here = target?.entry?.row.id;
  const step = (dir: number) => lock(stepEntry(order, here ?? lockedId, dir)?.row.id);

  const onKeyDown = (e: KeyboardEvent) =>
    runKey(e, {
      ArrowRight: () => step(1),
      ArrowLeft: () => step(-1),
      ArrowDown: () => lock(stepRow(order, here ?? lockedId, 1, cols)?.row.id),
      ArrowUp: () => lock(stepRow(order, here ?? lockedId, -1, cols)?.row.id),
      Home: () => lock(order[0]?.row.id),
      End: () => lock(order.at(-1)?.row.id),
      Escape: () => !!lockedId && lock(undefined),
    });

  const answered = map.order.filter((e) => ["router", "host", "private"].includes(e.kind));
  const summary = {
    answered: answered.length,
    silent: counts.silent,
    makers: new Set(answered.map((e) => e.row.vendor).filter(Boolean)).size,
    groups: counts.group,
  };
  const position = here ? order.findIndex((e) => e.row.id === here) : undefined;
  const statusId = `devices-${loaded.id}-readout`;

  useCommands([
    ...FILTERS.map((f) => ({
      id: `filter-${f}`,
      title: f === "all" ? "Show every entry" : `Show only ${KIND_PLURAL[f].toLowerCase()}`,
      run: () => setFilter(f),
    })),
    {
      id: "copy-csv",
      title: "Copy devices as CSV",
      run: () => void navigator.clipboard?.writeText(csv(shown)),
    },
  ]);

  return (
    <>
      {rows.length === 0 ? (
        <Empty title="Nothing in this table">This scan has no entries.</Empty>
      ) : (
        <div ref={host} className="dv-deck" data-wide={wide ? "" : undefined}>
          <SubnetMapView
            map={map}
            cols={cols}
            cell={cell}
            target={target}
            locked={state === "lock"}
            filter={filter}
            counts={counts}
            bootKey={loaded.id}
            onFilter={(f) => {
              setFilter(f);
              if (locked && f !== "all" && locked.kind !== f) lock(undefined);
            }}
            onPoint={(t) =>
              setHover(t.entry && !passes(t.entry.kind) ? { octet: t.octet ?? 0 } : t)
            }
            onLeave={() => setHover(undefined)}
            onPick={(t) =>
              lock(
                t.entry && passes(t.entry.kind) && t.entry !== locked ? t.entry.row.id : undefined,
              )
            }
            onKeyDown={onKeyDown}
            label={`Subnet map: ${rows.length} entries at their addresses. The arrow keys step from entry to entry.`}
            describedBy={statusId}
          />
          <DevicesReadout
            id={statusId}
            state={state}
            target={target}
            map={map}
            summary={summary}
            position={position !== undefined && position >= 0 ? position : undefined}
            count={order.length}
            onStep={step}
            onRelease={() => lock(undefined)}
          />
        </div>
      )}
      {shown.length ? (
        <DataTable
          caption="Device list"
          code={`${shown.length} of ${rows.length}`}
          rowLabel={(r) => r.host ?? r.ip}
          columns={columns(withPorts, withLatency, (id) => lock(id))}
          rows={shown}
          selected={locked ? [locked.row.id] : []}
          defaultSort={{ column: "ip", direction: "ascending" }}
          className="dev-table"
        />
      ) : null}
      <Collapsible label="What this list can and cannot see" summary="read before trusting a count">
        <div className="prose">
          <p>
            <b>ARP is a cache, not a census.</b> <code>arp -a</code> lists the hosts this machine
            has exchanged packets with lately (entries expire within minutes). A device that has
            been quiet, or that never talks to this machine, is not in it. A phone asleep on Wi-Fi
            often is not.
          </p>
          <p>
            <b>A sweep finds more.</b> <code>sudo nmap -sn 192.168.1.0/24</code> (with your own
            subnet) sends an ARP request to every address in it and records who answers, so it finds
            hosts you have never talked to. It needs root (Administrator on Windows) to send ARP;
            without it nmap probes TCP ports instead, misses more and records no MACs. Devices that
            ignore ARP are rare on a LAN, but isolated guest Wi-Fi (client isolation) hides everyone
            from everyone.
          </p>
          <p>
            <b>Same subnet only.</b> ARP does not cross a router: this shows your own subnet, not a
            guest network or a second router behind yours.
          </p>
          <p>
            <b>Vendor means the chip, not always the brand.</b> The first three bytes name who
            registered the block: often the maker of the Wi-Fi module, so a smart plug may show a
            module maker. Lookup uses {size.vendors} vendors ({size.prefixes.toLocaleString()}{" "}
            prefixes) from the IEEE MA-L registry; an address from another vendor shows Unknown.
          </p>
        </div>
      </Collapsible>
    </>
  );
}

export const devices = defineScanPane("devices", {
  title: "Devices",
  icon: Network,
  width: { min: 320, comfortable: 560 },
  Body: DevicesView,
});
