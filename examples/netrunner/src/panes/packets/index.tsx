/**
 * The packet list: every packet of a capture, as Wireshark's top pane lists them (No., Time, Source, Destination,
 * Protocol, Length, Info), with a display filter and TCP analysis rows flagged. Captures run to thousands of packets,
 * so only the rows in view are drawn. J/K and the arrows move the cursor, which is the selection: the dissection,
 * bytes, layers and ladder panes beside it follow. Enter opens the dissection, Space peeks; a capture of your own
 * opens by button or by dropping the file on the pane.
 */
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import {
  definePane,
  useCommands,
  useJali,
  useJaliState,
  usePaneState,
  useTitle,
  type PaneProps,
} from "jali-layout/react";
import { keyHint, type ObjectRef } from "jali-layout";
import { Rows3 } from "lucide-react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Collapsible } from "#src/vendor/cyberspec/components/ui/collapsible.tsx";
import { Select } from "#src/vendor/cyberspec/components/ui/select.tsx";
import { TextField } from "#src/vendor/cyberspec/components/ui/text-field.tsx";
import { CAPTURES, captureTitle, DEFAULT_COMPARISON } from "#src/packets/captures.ts";
import { topLayer } from "#src/packets/fields.ts";
import { parseFilter } from "#src/packets/filter.ts";
import type { Capture, Packet } from "#src/packets/types.ts";
import { FLAG_MEANS, isRetransmission } from "#src/packets/tcp-analysis.ts";
import { bare, listMove } from "#src/ui/lib/keys.ts";
import { Empty } from "#src/ui/molecules/states.tsx";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";
import { CaptureGate } from "../packet-pane/gate";
import { OpenButton, useOpenCapture, type OpenCapture } from "../packet-pane/open-capture";
import { RecordSteps } from "./record-steps";
import { openFollower } from "../lab";
import { bytes } from "../bytes";
import { compare } from "../compare";
import { ladder } from "../ladder";
import { layers } from "../layers";
import { packet } from "../packet";
import { packetOf } from "../refs";
import { PacketTimeline } from "./timeline";
import { useVirtualRows } from "./virtual-rows";

const packetsParams = { capture: String };

/** Row heights match `--pk-row` in styles/panes/packets.css. */
const ROWS = { wide: 28, narrow: 46, narrowBelow: 560, overscan: 12 };

const isFlagged = (p: Packet) => p.analysis.length > 0;

function PacketList(pane: PaneProps<typeof packetsParams>) {
  const { params, openHere } = pane;
  const show = (capture: string) => openHere(packets({ capture }));
  const file = useOpenCapture(show);
  return (
    <PaneBody className="pk-list" {...file.dropProps}>
      {file.input}
      <CaptureGate id={params.capture} onOpened={show}>
        {(capture) => <ListBody capture={capture} pane={pane} file={file} />}
      </CaptureGate>
      <p className="pk-drop" aria-hidden>
        Drop a .pcap or .pcapng to open it
      </p>
    </PaneBody>
  );
}

function ListBody({
  capture,
  pane,
  file,
}: {
  capture: Capture;
  pane: PaneProps<typeof packetsParams>;
  /** The pane's way to open a file: a drop on the pane, ⌘K, or the button. */
  file: OpenCapture;
}) {
  const { node, focused, select, peek, openHere, openBeside } = pane;
  const jali = useJali();
  const [filterText, setFilterText] = usePaneState("filter", "", {
    parse: (v) => (typeof v === "string" ? v : undefined),
  });
  const filter = useMemo(() => parseFilter(filterText), [filterText]);
  const rows = useMemo(
    () => (filter.ok ? capture.packets.filter(filter.test) : capture.packets),
    [capture, filter],
  );
  useTitle(`Packets · ${capture.title}`);

  // The cursor is the list's selection in Jali.
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  const picked = packetOf(selected);
  const cursorN = picked?.capture === capture.id ? picked.n : undefined;
  const at = cursorN === undefined ? -1 : rows.findIndex((p) => p.n === cursorN);
  const current = cursorN === undefined ? undefined : capture.packets[cursorN - 1];
  // A packet of this capture by number, as the params the packet panes take.
  const of = (n: number) => ({ capture: capture.id, n });
  const moveTo = (n: number) => select(packet(of(n)));

  // Nothing selected on this list yet (a new capture, or no following packet pane): start on the first row.
  const first = rows[0]?.n;
  useEffect(() => {
    if (cursorN === undefined && first !== undefined)
      select(packet({ capture: capture.id, n: first }));
  }, [cursorN, first, capture.id, select]);

  // A filter that hides the selected packet says so, once, as it changes: the detail keeps the packet, with Jali's
  // "not in the current results" note. The whole capture is loaded, so "not in results" is known, not guessed.
  const hidden = cursorN !== undefined && at < 0;
  const reported = useRef(hidden);
  useEffect(() => {
    if (reported.current === hidden || cursorN === undefined) return;
    reported.current = hidden;
    select(packet({ capture: capture.id, n: cursorN }), hidden ? { inResults: false } : undefined);
  }, [hidden, cursorN, capture.id, select]);

  const openKind = (ref: ObjectRef) => openFollower(jali, node.id, ref);
  /**
   * A tap or click picks a packet. Where nothing following the list is on screen and its dissection is folded, tucked
   * or a tab away (a phone shows one pane), it goes on to the dissection, as a list does on a phone. Beside the list,
   * the panes following it show the packet already; and a maximised list stays as it is (the rest are hidden).
   */
  const pick = (n: number) => {
    moveTo(n);
    const followers = jali.model().panes.filter((f) => f.linkedTo === node.id && f.follows);
    const dissection = followers.find((f) => f.ref.kind === "packet");
    const away = dissection && dissection.where !== "shown" && dissection.where !== "hidden";
    if (away && !followers.some((f) => f.where === "shown")) jali.actions.focus(dissection.id);
  };
  const nextWhere = (test: (p: Packet) => boolean) => {
    const from = cursorN ?? 0;
    const next = rows.find((p) => p.n > from && test(p)) ?? rows.find(test);
    if (next) moveTo(next.n);
  };
  const noPacket = current ? false : "No packet selected";

  useCommands([
    {
      id: "open-packet",
      title: current ? `Open packet ${current.n}'s dissection beside` : "Open dissection beside",
      keys: keyHint("Enter"),
      disabled: noPacket,
      run: () => current && openKind(packet(of(current.n))),
    },
    {
      id: "open-bytes",
      title: "Open bytes beside",
      disabled: noPacket,
      run: () => current && openKind(bytes(of(current.n))),
    },
    {
      id: "open-layers",
      title: "Open layers beside",
      disabled: noPacket,
      run: () => current && openKind(layers(of(current.n))),
    },
    {
      id: "open-ladder",
      title: "Open ladder diagram beside",
      run: () => openKind(ladder({ capture: capture.id })),
    },
    {
      id: "compare",
      title: "Compare TLS 1.3 over TCP with HTTP/3 over QUIC beside",
      run: () => openBeside(compare(DEFAULT_COMPARISON)),
    },
    {
      id: "next-retransmission",
      title: "Next retransmission",
      disabled: rows.some(isRetransmission) ? false : "No retransmissions in these packets",
      run: () => nextWhere(isRetransmission),
    },
    {
      id: "next-flagged",
      title: "Next TCP analysis flag",
      disabled: rows.some(isFlagged) ? false : "No TCP analysis flags in these packets",
      run: () => nextWhere(isFlagged),
    },
    { id: "open-file", title: "Open a capture file…", run: file.pick },
    {
      id: "clear-filter",
      title: "Clear the display filter",
      disabled: filterText ? false : "No filter set",
      run: () => setFilterText(""),
    },
  ]);

  const list = useVirtualRows(rows.length, at, ROWS);

  const onKeyDown = (e: KeyboardEvent) => {
    const to = listMove(e, at, rows.length, { rows: true, page: list.page });
    const row = to === null ? undefined : rows[to];
    if (row) moveTo(row.n);
    else if (!bare(e)) return;
    else if (e.key === "Enter" && current) openKind(packet(of(current.n)));
    else if (e.key === " " && current) peek(packet(of(current.n)));
    else return;
    e.preventDefault();
  };

  // The rows drawn, by index: those in view, and the cursor's always, so the list's active descendant exists even
  // mid-scroll.
  const drawn = Array.from({ length: list.end - list.start }, (_, i) => list.start + i);
  if (at >= 0 && (at < list.start || at >= list.end)) drawn.push(at);
  const cursorRow = rows[at];
  const optionId = (n: number) => `${node.id}-pk-${n}`;
  const options = [
    // Every built-in capture is generated, so a tag on each would say nothing; a file of your own is the one marked.
    ...CAPTURES.map((c) => ({ value: c.id, label: c.title })),
    ...(capture.madeUp
      ? []
      : [{ value: capture.id, label: capture.fileName ?? "Your file", code: "Your file" }]),
  ];
  const count = (n: number) => n.toLocaleString("en");

  return (
    <>
      <div className="pk-toolbar">
        <Select
          label="Capture"
          options={options}
          value={capture.id}
          onValueChange={(v) => v && v !== capture.id && openHere(packets({ capture: v }))}
        />
        <TextField
          label="Display filter"
          value={filterText}
          onValueChange={setFilterText}
          placeholder="tcp, port 443, ip.addr==…"
          clearable
          error={filter.ok ? undefined : filter.error}
          className="pk-filter"
        />
        {/* What the filter leaves, beside it. A filter that doesn't parse filters nothing: the count says so. Where
            the capture came from is the picker's to say (a file of your own is tagged), and the dissection's. */}
        <div className="pk-about">
          <span className="pk-count" aria-live="polite">
            {rows.length === capture.packets.length
              ? `${count(capture.packets.length)} packets`
              : `${count(rows.length)} of ${count(capture.packets.length)} packets`}
            {filter.ok ? (
              <span className="pk-format"> · {capture.format}</span>
            ) : (
              " · filter not applied"
            )}
          </span>
          <OpenButton file={file} />
        </div>
      </div>
      {file.error || capture.warnings.length ? (
        <div className="pk-notes">
          {file.error ? (
            <p className="pk-error" role="alert">
              {file.error}
            </p>
          ) : null}
          {capture.warnings.map((w) => (
            <p key={w} className="pk-warning">
              {w}
            </p>
          ))}
        </div>
      ) : null}
      {capture.packets.length > 1 ? (
        <PacketTimeline
          packets={capture.packets}
          rows={rows}
          current={cursorN}
          view={
            rows[list.first] && rows[list.last]
              ? [rows[list.first]?.n ?? 0, rows[list.last]?.n ?? 0]
              : undefined
          }
          onPick={moveTo}
          label={`Timeline of ${capture.title}`}
        />
      ) : null}
      <div className="pk-head" data-narrow={list.narrow ? "" : undefined} aria-hidden>
        <span className="pk-c-no">No.</span>
        {list.narrow ? (
          <span>Source → destination</span>
        ) : (
          <>
            <span className="pk-c-time">Time</span>
            <span className="pk-c-src">Source</span>
            <span className="pk-c-dst">Destination</span>
            <span className="pk-c-proto">Protocol</span>
            <span className="pk-c-len" title="Length on the wire, bytes">
              Len
            </span>
            <span className="pk-c-info">Info</span>
          </>
        )}
      </div>
      {/* With no rows it is no list: the note and its button stand on their own, not inside a listbox. */}
      <div
        ref={list.ref}
        className="pk-rows"
        {...(rows.length
          ? {
              role: "listbox",
              "aria-label": `Packets in ${capture.title}`,
              tabIndex: 0,
              "aria-activedescendant": cursorRow ? optionId(cursorRow.n) : undefined,
              title: "J and K move, ↵ dissects, Space peeks",
              onKeyDown,
            }
          : {})}
        data-narrow={list.narrow ? "" : undefined}
      >
        {rows.length === 0 ? (
          <Empty
            title="No packet matches the filter"
            action={
              <Button
                size="sm"
                onClick={() => {
                  setFilterText("");
                  // The list is back under the button: go on from there.
                  requestAnimationFrame(() => list.ref.current?.focus());
                }}
              >
                Clear the filter
              </Button>
            }
          >
            None of the {count(capture.packets.length)} packets match <code>{filterText}</code>. The
            examples under Help, below the list, show what a filter can say.
          </Empty>
        ) : (
          <div className="pk-space" style={{ height: rows.length * list.rowHeight }}>
            {drawn.map((index) => {
              const p = rows[index];
              if (!p) return null;
              return (
                <PacketRow
                  key={p.n}
                  p={p}
                  id={optionId(p.n)}
                  narrow={list.narrow}
                  selected={p.n === cursorN}
                  active={p.n === cursorN && focused}
                  index={index}
                  setSize={rows.length}
                  top={index * list.rowHeight}
                  onClick={() => (p.n === cursorN ? openKind(packet(of(p.n))) : pick(p.n))}
                />
              );
            })}
          </div>
        )}
      </div>
      <ListHelp summary={capture.summary} />
    </>
  );
}

/** One packet's row: on one line when wide, folded into two (addresses beside the protocol) when narrow. */
function PacketRow({
  p,
  id,
  narrow,
  selected,
  active,
  index,
  setSize,
  top,
  onClick,
}: {
  p: Packet;
  id: string;
  narrow: boolean;
  selected: boolean;
  active: boolean;
  index: number;
  setSize: number;
  top: number;
  onClick: () => void;
}) {
  const flagged = isFlagged(p);
  const proto = (
    <span className="pk-c-proto" data-layer={topLayer(p)}>
      {p.protocol}
    </span>
  );
  const info = (
    <span className="pk-c-info">
      {flagged ? (
        <span className="pk-flag" aria-hidden title={FLAG_MEANS}>
          !
        </span>
      ) : null}
      {p.info}
    </span>
  );
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      aria-setsize={setSize}
      aria-posinset={index + 1}
      data-active={active ? "" : undefined}
      data-flagged={flagged ? "" : undefined}
      className="pk-row"
      style={{ transform: `translateY(${top}px)` }}
      onClick={onClick}
    >
      <span className="pk-c-no">{p.n}</span>
      {/* Narrow, the time gives way to the addresses: the order of the rows already says when. */}
      {narrow ? null : <span className="pk-c-time">{p.rel.toFixed(6)}</span>}
      {/* Narrow, the first line is who to whom, in full, and the second what: the protocol and the info. */}
      {narrow ? (
        <>
          <span className="pk-c-addr">
            {p.src} → {p.dst}
          </span>
          {proto}
          {info}
        </>
      ) : (
        <>
          <span className="pk-c-src">{p.src}</span>
          <span className="pk-c-dst">{p.dst}</span>
          {proto}
          <span className="pk-c-len">{p.wireLength}</span>
          {info}
        </>
      )}
    </div>
  );
}

const FILTER_EXAMPLES: [string, string][] = [
  ["tcp", "a protocol: eth arp ip ipv6 icmp icmpv6 udp tcp dns mdns dhcp http tls quic"],
  ["ip.addr==192.168.1.1", "either address; also ip.src, ip.dst"],
  ["port 443", "either port, TCP or UDP; also tcp.port==80, udp.port==53"],
  ["tcp.stream==0", "one TCP connection; also udp.stream"],
  [
    "tcp.analysis.flags",
    "any TCP analysis flag; also tcp.analysis.retransmission, .duplicate_ack, .window_update, .zero_window, .lost_segment",
  ],
  ["dns || dhcp", "or; && for and, ! for not, and parentheses"],
];

/** Under the list: what this capture shows, the filter syntax, and how to record a capture of your own. */
function ListHelp({ summary }: { summary: string }) {
  // Opened at the pane's foot, it would open out of sight: bring it into view once it has its height.
  const help = useRef<HTMLDivElement>(null);
  const reveal = (open: boolean) => {
    if (open) setTimeout(() => help.current?.scrollIntoView({ block: "nearest" }), 220);
  };
  return (
    <Collapsible
      label={summary ? "About this capture" : "Filters and recording"}
      summary="Help"
      onOpenChange={reveal}
    >
      <div className="pk-help" ref={help}>
        {summary ? <p className="pk-summary">{summary}</p> : null}
        <h3 className="pk-section">Display filter</h3>
        <dl className="pk-syntax">
          {FILTER_EXAMPLES.map(([code, what]) => (
            <div key={code}>
              <dt>
                <code>{code}</code>
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <h3 className="pk-section">Record your own</h3>
        <RecordSteps />
      </div>
    </Collapsible>
  );
}

export const packets = definePane("packets", {
  params: packetsParams,
  title: ({ capture }) => `Packets · ${captureTitle(capture)}`,
  icon: Rows3,
  width: { min: 320, comfortable: 720 },
  height: { min: 280 },
  // It reports select(packet(...)): with nothing selected, it starts on what its following packet pane shows.
  selects: "packet",
  Component: PacketList,
});
