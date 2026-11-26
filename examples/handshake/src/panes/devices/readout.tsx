/**
 * The Devices pane's readout: what the targeted address is. Its kind and maker, its name, the address (decoding in),
 * one or two sentences on what it is, then its MAC taken apart: the maker's three bytes and the device's three, and
 * the two flag bits in the first byte that say whether the address is for one device or a group, and whether a maker
 * assigned it or the device made it up. With nothing targeted it reads out the subnet as a whole.
 *
 * Its bar says what it is doing, as the Bytes pane's does: idle, scanning (the pointer is over an address) or locked.
 */
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useDecoded, useFxLevel } from "#src/ui/lib/motion.ts";
import {
  emptyGloss,
  entryGloss,
  entryTitle,
  KIND_LABEL,
  macParts,
  type Entry,
  type SubnetMap,
} from "./map-model";
import type { Target } from "./map";

export type ScanState = "idle" | "scan" | "lock";

const STATE_LABEL: Record<ScanState, string> = {
  idle: "Standing by",
  scan: "Scanning",
  lock: "Locked",
};

export function DevicesReadout({
  id,
  state,
  target,
  map,
  summary,
  position,
  count,
  onStep,
  onRelease,
}: {
  id: string;
  state: ScanState;
  target?: Target;
  map: SubnetMap;
  summary: { answered: number; silent: number; makers: number; groups: number };
  position?: number;
  count: number;
  onStep: (dir: number) => void;
  onRelease: () => void;
}) {
  const entry = target?.entry;
  const address = entry
    ? entry.row.ip || "No address"
    : target && map.prefix
      ? `${map.prefix}.${target.octet}`
      : `${summary.answered}${map.prefix ? " of 254" : ""} answered`;
  const value = useDecoded(address, useFxLevel() === "full");
  const kicker = entry
    ? [
        KIND_LABEL[entry.kind],
        entry.row.vendor && entry.kind !== "host" ? entry.row.vendor : undefined,
      ]
    : target
      ? ["Empty"]
      : ["Your subnet"];
  const empty = target && !entry ? emptyGloss(target.octet ?? 0) : undefined;

  return (
    <section
      className="dv-ro"
      data-state={state}
      data-kind={entry?.kind ?? (target ? "empty" : undefined)}
      aria-labelledby={`${id}-title`}
    >
      <div className="dv-ro-bar">
        <p className="dv-ro-where">
          <span className="dv-ro-state">{STATE_LABEL[state]}</span>
          <span className="dv-ro-path">
            {kicker.filter(Boolean).map((x, k) => (
              <span key={k}>{x}</span>
            ))}
          </span>
        </p>
        <span className="dv-ro-nav">
          <button
            type="button"
            className="dv-ro-btn"
            onClick={() => onStep(-1)}
            aria-label="Previous entry"
            title="Previous entry (←)"
          >
            <ChevronLeft size={14} aria-hidden />
          </button>
          <span className="dv-ro-count" aria-hidden>
            {position !== undefined ? String(position + 1).padStart(2, "0") : "--"}
            <span> / {String(count).padStart(2, "0")}</span>
          </span>
          <button
            type="button"
            className="dv-ro-btn"
            onClick={() => onStep(1)}
            aria-label="Next entry"
            title="Next entry (→)"
          >
            <ChevronRight size={14} aria-hidden />
          </button>
          {state === "lock" ? (
            <button
              type="button"
              className="dv-ro-btn"
              onClick={onRelease}
              aria-label="Release the entry"
              title="Release (Esc)"
            >
              <X size={14} aria-hidden />
            </button>
          ) : null}
        </span>
      </div>

      <div className="dv-ro-read">
        <h3 id={`${id}-title`} className="dv-ro-title">
          {entry ? entryTitle(entry) : empty ? empty.title : "What this machine can see"}
        </h3>
        {address ? (
          <p className="dv-ro-value">
            <span aria-hidden>{value}</span>
            <span className="dv-sr">{address}</span>
          </p>
        ) : null}
      </div>

      {entry ? (
        <>
          <p className="dv-ro-gloss">{entryGloss(entry)}</p>
          <Mac entry={entry} />
          <Facts entry={entry} />
        </>
      ) : empty ? (
        <p className="dv-ro-gloss">{empty.gloss}</p>
      ) : (
        <>
          <p className="dv-ro-gloss">
            {summary.answered} {summary.answered === 1 ? "device" : "devices"} answered this machine
            lately
            {summary.silent ? `, and ${summary.silent} did not` : ""}. Every other address is dark:
            empty, or quiet. An ARP table is a cache of who you have talked to, not a census.
          </p>
          <dl className="dv-ro-facts">
            <div>
              <dt>Makers</dt>
              <dd>{summary.makers}</dd>
            </div>
            <div>
              <dt>No reply</dt>
              <dd>{summary.silent}</dd>
            </div>
            <div>
              <dt>Group addresses</dt>
              <dd>{summary.groups}</dd>
            </div>
          </dl>
          <p className="dv-ro-hint">Point at an address to scan it, and click to lock on.</p>
        </>
      )}
    </section>
  );
}

/** The MAC address taken apart: who assigned it, and its first byte's two flag bits. */
function Mac({ entry }: { entry: Entry }) {
  const mac = macParts(entry.row.mac);
  if (!mac)
    return (
      <div className="dv-mac" data-none="">
        <p className="dv-mac-label">MAC address</p>
        <p className="dv-ro-gloss">
          {entry.row.mac ??
            "None: nothing answered the ARP request, so there is no hardware address."}
        </p>
      </div>
    );
  const head = mac.group
    ? mac.bytes.every((b) => b === "ff")
      ? "Everyone"
      : "A group"
    : mac.local
      ? "Made up by the device"
      : `Maker · ${entry.row.vendor ?? "not in the table"}`;
  return (
    <div
      className="dv-mac"
      data-group={mac.group ? "" : undefined}
      data-local={mac.local ? "" : undefined}
    >
      <p className="dv-mac-label">MAC address</p>
      <div className="dv-mac-bytes" aria-label={`MAC address ${mac.bytes.join(":")}`} role="img">
        <span className="dv-mac-half" data-half="oui">
          <span className="dv-mac-row">
            {mac.bytes.slice(0, 3).map((b, k) => (
              <b key={k}>{b}</b>
            ))}
          </span>
          <span className="dv-mac-cap">{head}</span>
        </span>
        <span className="dv-mac-half" data-half="nic">
          <span className="dv-mac-row">
            {mac.bytes.slice(3).map((b, k) => (
              <b key={k}>{b}</b>
            ))}
          </span>
          <span className="dv-mac-cap">{mac.group ? "Group" : "This device"}</span>
        </span>
      </div>
      <div className="dv-bits">
        <span className="dv-bits-label">
          First byte <span className="mono">{mac.bytes[0]}</span>
        </span>
        <span className="dv-bits-row" aria-hidden>
          {Array.from(mac.bits, (bit, k) => (
            <b
              key={k}
              data-flag={k === 6 ? "local" : k === 7 ? "group" : undefined}
              data-on={bit === "1" ? "" : undefined}
            >
              {bit}
            </b>
          ))}
        </span>
        <ul className="dv-bits-say">
          <li data-on={mac.local ? "" : undefined}>
            <b>L</b> {mac.local ? "1: made up locally" : "0: assigned by the maker"}
          </li>
          <li data-on={mac.group ? "" : undefined}>
            <b>G</b> {mac.group ? "1: for a group" : "0: for one device"}
          </li>
        </ul>
      </div>
    </div>
  );
}

function Facts({ entry }: { entry: Entry }) {
  const d = entry.row.device;
  const facts: [string, string][] = [];
  if (entry.row.host && entry.kind !== "group") facts.push(["Name", entry.row.host]);
  if (entry.row.vendorSource === "nmap") facts.push(["Maker from", "nmap's own table"]);
  if (d.latencyMs !== undefined) facts.push(["Round trip", `${d.latencyMs.toFixed(1)} ms`]);
  if (d.state) facts.push(["State", d.state]);
  if (d.ports?.length)
    facts.push([
      "Open ports",
      d.ports.map((p) => `${p.port}/${p.protocol}${p.service ? ` ${p.service}` : ""}`).join(", "),
    ]);
  if (!facts.length) return null;
  return (
    <dl className="dv-ro-facts">
      {facts.map(([k, v]) => (
        <div key={k} data-wide={v.length > 24 ? "" : undefined}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
