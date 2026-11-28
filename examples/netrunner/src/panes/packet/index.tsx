/**
 * One packet, dissected: its headers as a stack, outermost first, each opening to its fields with their values and
 * sizes (dissection-tree.tsx). Moving through the tree (arrows, or a click) lights the field's bytes in the
 * bytes pane, and the inspector docked under the tree says what the field is and why it matters. Branches stay open
 * as you move from packet to packet, so the header you were reading stays open in the next one.
 */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCommands } from "jali-layout/react";
import { ChevronsDownUp, ChevronsUpDown, ScanSearch } from "lucide-react";
import { Alert } from "#src/vendor/cyberspec/components/ui/alert.tsx";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { hex } from "#src/packets/bytes.ts";
import { byteIndex, pathTo, valueParts } from "#src/packets/fields.ts";
import { highlightKey, lockField } from "#src/packets/highlight.ts";
import { LAYER_NAMES, type Field, type Packet } from "#src/packets/types.ts";
import { usePaneBody } from "#src/ui/molecules/pane-body.tsx";
import { useHighlight } from "../packet-pane/field";
import { PacketHead } from "../packet-pane/head";
import { definePacketPane, type PacketPaneProps } from "../packet-pane";
import { bytes } from "../bytes";
import { layers } from "../layers";
import { byteSpan, DissectionTree } from "./dissection-tree";

/** Every branch's id, for "expand all". */
const branches = (fields: readonly Field[]): string[] =>
  fields.flatMap((f) => (f.children?.length ? [f.id, ...branches(f.children)] : []));

function Dissection({ capture, packet: p, openBeside }: PacketPaneProps) {
  const key = highlightKey(capture.id, p.n);
  const { lit } = useHighlight(key);
  const index = byteIndex(p);
  // Open branches by field id: ids are the same for the same protocol in every packet (ip.flags, tcp.options).
  const [open, setOpen] = useState<string[]>(() => {
    const last = [...p.headers].reverse().find((h) => h.proto !== "data" && h.proto !== "frame");
    return last ? [last.id] : [];
  });
  const field = lit ? index.byId.get(lit) : undefined;
  // A field lit from the bytes pane may sit in a closed branch: open the way to it.
  const expanded = useMemo(() => {
    if (!lit) return open;
    const path = pathTo(p, lit).slice(0, -1);
    return path.every((id) => open.includes(id)) ? open : [...new Set([...open, ...path])];
  }, [lit, open, p]);
  const all = useMemo(() => branches(p.headers), [p]);
  const wire = p.headers.filter((h) => h.length > 0);

  useCommands([
    { id: "expand-all", title: "Expand every header", run: () => setOpen(all) },
    { id: "collapse-all", title: "Collapse every header", run: () => setOpen([]) },
    {
      id: "open-bytes",
      title: "Open this packet's bytes beside",
      run: () => openBeside(bytes({ capture: capture.id, n: p.n })),
    },
    {
      id: "open-layers",
      title: "Open this packet's layers beside",
      run: () => openBeside(layers({ capture: capture.id, n: p.n })),
    },
  ]);

  return (
    <>
      <PacketHead
        capture={capture}
        p={p}
        detail={`${p.wireLength} bytes · ${p.rel.toFixed(6)} s`}
        source
      >
        {p.plain ? (
          <Badge
            tone="signal"
            title="The QUIC Initial payload was decrypted here, with keys derived from the connection ID"
          >
            Initial decrypted
          </Badge>
        ) : null}
      </PacketHead>
      <p className="pk-info pk-mono">{p.info}</p>
      {p.analysis.length ? (
        <Alert tone="warning" title={p.analysis.map((a) => a.label).join(", ")}>
          {p.analysis.map((a) => a.why).join(" ")}
        </Alert>
      ) : null}
      <div className="pk-dx-bar">
        <h3 className="pk-section">
          Headers <span className="pk-dx-count">{wire.length}</span>
        </h3>
        {/* One switch: it says what it will do. */}
        {expanded.length >= all.length ? (
          <Button size="sm" tone="ghost" onClick={() => setOpen([])}>
            <ChevronsDownUp aria-hidden size={14} />
            Collapse all
          </Button>
        ) : (
          <Button size="sm" tone="ghost" onClick={() => setOpen(all)}>
            <ChevronsUpDown aria-hidden size={14} />
            Expand all
          </Button>
        )}
      </div>
      <DissectionTree
        p={p}
        label={`Packet ${p.n} headers`}
        value={lit}
        onValueChange={(v) => lockField(key, v)}
        expanded={expanded}
        onExpandedChange={setOpen}
      />
      <Inspector p={p} field={field} />
    </>
  );
}

/**
 * The lit field, in full: which header and layer it is in, its value, its bytes, and why it matters. Docked to the
 * bottom of the pane, so it stays in view however long the tree; the pane keeps the row being read clear of it.
 */
function Inspector({ p, field }: { p: Packet; field: Field | undefined }) {
  const body = usePaneBody();
  const ref = useRef<HTMLElement>(null);
  // Arrowing down scrolls the focused row into view: past the dock's height, so it isn't hidden behind it.
  useLayoutEffect(() => {
    const dock = ref.current;
    const scroller = body?.current;
    if (!dock || !scroller) return;
    const fit = () =>
      scroller.style.setProperty("scroll-padding-bottom", `${dock.offsetHeight + 8}px`);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(dock);
    return () => {
      ro.disconnect();
      scroller.style.removeProperty("scroll-padding-bottom");
    };
    // A ref's object never changes; the effect follows the field.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [field]);

  if (!field) {
    return <p className="pk-hint">Pick a field to light its bytes and see what it means.</p>;
  }
  const header = p.headers.find((h) => h.id === pathTo(p, field.id)[0]);
  const { main, note } = valueParts(field.value);
  const raw = field.length
    ? p.data.subarray(field.offset, field.offset + Math.min(field.length, 32))
    : undefined;
  return (
    <section
      ref={ref}
      className="pk-dx-dock"
      data-layer={field.layer}
      data-warn={field.warn ? "" : undefined}
      aria-label={`${field.name}, in detail`}
    >
      <div className="pk-dx-dock-kicker">
        <span>
          {header && header.id !== field.id ? `${header.short} · ` : ""}
          {LAYER_NAMES[field.layer]}
        </span>
        <span className="pk-dx-dock-span">{byteSpan(field)}</span>
      </div>
      <h4 className="pk-dx-dock-name">{field.name}</h4>
      {field.value ? (
        <p className="pk-dx-dock-val">
          {main}
          {note ? <span className="pk-dx-gloss"> ({note})</span> : null}
        </p>
      ) : null}
      {raw ? (
        <p className="pk-dx-dock-hex" aria-label={`Bytes: ${hex(raw, " ")}`}>
          {hex(raw, " ")}
          {field.length > 32 ? " …" : ""}
        </p>
      ) : (
        <p className="pk-dx-dock-note">Computed, or reassembled from earlier packets.</p>
      )}
      {field.why ? <p className="pk-dx-dock-why">{field.why}</p> : null}
    </section>
  );
}

export const packet = definePacketPane("packet", {
  // Short, as Bytes · #4 and Layers · #4 beside it: the list, or the lesson, names the capture.
  title: ({ n }) => `Packet ${n}`,
  icon: ScanSearch,
  width: { min: 300, comfortable: 460, max: 760 },
  height: { min: 240 },
  className: "pk-packet",
  Body: Dissection,
});
