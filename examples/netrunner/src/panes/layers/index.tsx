/**
 * A packet's layers as a stack (see stack.tsx): the letter on top, each header wrapped around it on the
 * row below, down to the frame as it leaves, all on one byte axis. One sentence over it says what the packet is
 * made of; the readout under it says what the scanned or locked row does, where it is addressed, who on the way reads
 * it, and where it doesn't fit the models' rows.
 *
 * Scanning a row lights its header in the dissection and the bytes beside it; locking it keeps it lit. Choosing a
 * header or field in those panes locks its row here.
 */
import { Layers as LayersIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { byteIndex, pathTo, stackOf } from "#src/packets/fields.ts";
import { endPreview, highlightKey, lockField, previewField } from "#src/packets/highlight.ts";
import { useHighlight } from "../packet-pane/field";
import { PacketHead } from "../packet-pane/head";
import { definePacketPane, type PacketPaneProps } from "../packet-pane";
import { stackModel, type StackModel } from "./model";
import { LayerReadout, Stack } from "./stack";

function Layers({ capture, packet: p }: PacketPaneProps) {
  const stack = useMemo(() => stackOf(p), [p]);
  const model = useMemo(() => stackModel(stack, p.data.length, byteIndex(p).layer), [p, stack]);
  const key = highlightKey(capture.id, p.n);
  const { lit, locked } = useHighlight(key);

  // Pointing previews a row; a click, the keys, or another pane lock one. Leaving goes back to the locked one.
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // A field locked here or in the dissection or the bytes locks its header's row.
  useEffect(() => {
    const header = locked ? pathTo(p, locked)[0] : undefined;
    if (header) setPicked(header);
  }, [locked, p]);

  const byId = (id: string | null) =>
    id ? model.lanes.flat().find((n) => n.id === id) : undefined;
  const top = model.rows.at(-1)?.[0];
  const shown = byId(hover) ?? byId(picked) ?? top;
  if (!shown) return <PacketHead capture={capture} p={p} detail={p.info} />;

  const onHover = (id: string | null) => {
    setHover(id);
    const n = byId(id);
    if (n?.header) previewField(key, n.id);
    else if (!id) endPreview(key);
  };
  const onPick = (id: string | null) => {
    setPicked(id);
    const n = byId(id);
    // A letter no dissector named has no header to light: what was lit stays.
    if (n && !n.header) return;
    lockField(key, id);
  };

  const readoutId = `${key}-layer`;
  return (
    <>
      <PacketHead capture={capture} p={p} detail={p.info} />
      <Summary model={model} />
      <Stack
        model={model}
        shown={shown}
        picked={picked}
        bootKey={key}
        onHover={onHover}
        onPick={onPick}
      />
      <LayerReadout
        id={readoutId}
        node={shown}
        stack={stack}
        locked={shown.id === picked}
        lit={lit}
        onField={(id) => lockField(key, id)}
      />
      <p className="pk-lyr-foot">
        Rows are numbered by OSI's seven layers, a teaching model; the thin ones are layers this
        packet leaves empty. The internet was built on TCP/IP's four (RFC 1122), and real stacks
        blur even those: network cards compute TCP checksums, and QUIC lives in the program, not the
        kernel.
      </p>
    </>
  );
}

/** The packet in a sentence: how much of it is headers, and what they are wrapped around. */
function Summary({ model: m }: { model: StackModel }) {
  const b = (n: number) => <b>{`${n.toLocaleString("en")}\u202fB`}</b>;
  const pad = m.pad ? <>, and {b(m.pad)} of padding</> : null;
  return (
    <p className="pk-lyr-sum">
      {m.letter === 0 ? (
        <>
          {b(m.total)} on the wire: {b(m.headers)} of headers
          {m.pad ? <> and {b(m.pad)} of padding</> : null}, with nothing inside them.
        </>
      ) : (
        <>
          {b(m.total)} on the wire: {b(m.headers)} of headers wrapped around {b(m.letter)}
          {m.sealed
            ? m.letterName
              ? ` of sealed ${m.letterName}`
              : ", sealed"
            : ` of ${m.letterName}`}
          {pad}.
        </>
      )}
    </p>
  );
}

export const layers = definePacketPane("layers", {
  // "#4", as the dissection heads a packet: short enough for three tabs under the packet in the course.
  title: ({ n }) => `Layers · #${n}`,
  icon: LayersIcon,
  width: { min: 320, comfortable: 520, max: 820 },
  height: { min: 240 },
  className: "pk-layers",
  region: ({ n }) => `Layers of packet ${n}`,
  Body: Layers,
});
