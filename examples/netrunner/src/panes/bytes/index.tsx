/**
 * A packet's bytes, decoded. Over them, the headers as a strip in byte order, each in its layer's colour and as wide
 * as its bytes; under that, the hex dump, each field's bytes a block of their own; and beside it (under it, in a
 * narrow pane) the decoder, which says what the targeted bytes are and shows how they are read.
 *
 * Pointing at a byte previews its field: it is outlined, the rest steps back, the decoder reads it and the
 * dissection lights it. A click holds it, so it stays when the pointer leaves; the arrow keys step from field to
 * field; Escape lets go. A header in the strip, or a field in the dissection, is held the same way. A decrypted QUIC
 * Initial can be shown as it was on the wire or as plaintext.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Binary } from "lucide-react";
import { SegmentedControl } from "#src/vendor/cyberspec/components/ui/segmented-control.tsx";
import { byteIndex, displayLayer } from "#src/packets/fields.ts";
import { endPreview, highlightKey, lockField, previewField } from "#src/packets/highlight.ts";
import { LAYER_NAMES } from "#src/packets/types.ts";
import { runKey } from "#src/ui/lib/keys.ts";
import { useHighlight } from "../capture";
import { definePacketPane, type PacketPaneProps } from "../packet-pane";
import { Matrix } from "./matrix";
import { BytesReadout } from "./readout";
import { segmentsOf, stepUnit, unitAt, unitsOf, type Segment } from "./units";

/** Narrower than this, the decoder goes under the dump. */
const STACK = 540;
/** Room the dump needs for sixteen bytes a row, and for eight, at its smallest type. */
const SIXTEEN = 566;
const EIGHT = 330;
/** The decoder beside the dump: what it would like before the dump goes to sixteen a row, its least and most. */
const READOUT = 300;
const MIN_READOUT = 240;
const MAX_READOUT = 440;
const GAP = 16;

function Dump({ capture, packet: p }: PacketPaneProps) {
  // The pane's title names the packet, and the strip its headers and size: no head line over them.
  const key = highlightKey(capture.id, p.n);
  const { lit, locked } = useHighlight(key);
  const index = byteIndex(p);
  const units = unitsOf(p);
  const [mode, setMode] = useState<"wire" | "plain">("wire");
  const data = mode === "plain" && p.plain ? p.plain : p.data;

  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  // Measured on the pane's body, not the deck: side by side, the deck narrows itself to what it holds.
  useLayoutEffect(() => {
    const el = host.current?.parentElement;
    if (!el) return;
    const measure = () => {
      const css = getComputedStyle(el);
      setWidth(el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  // Side by side from a modest width, the dump at eight bytes a row or sixteen; the decoder takes what is left.
  const wide = width >= STACK;
  const perRow = (wide ? width - GAP - READOUT : width) >= SIXTEEN ? 16 : 8;
  const natural = perRow === 16 ? SIXTEEN : EIGHT;
  const readout = wide ? Math.min(MAX_READOUT, Math.max(MIN_READOUT, width - GAP - natural)) : 0;
  const room = wide ? width - GAP - readout : width;
  // With room to spare the dump's type grows, up to 16px.
  const grow = Math.max(1, Math.min(16 / 12.5, room / natural));

  // Pointing previews a field; a click, the keys, the strip or the dissection lock one. Leaving the bytes goes back
  // to the locked one. While the pointer is over them, the bytes don't scroll to follow what it lights.
  const [pointing, setPointing] = useState(false);
  const preview = (id: string | null) => {
    setPointing(true);
    previewField(key, id);
  };
  const leave = () => {
    setPointing(false);
    endPreview(key);
  };
  const lock = (id: string | null) => lockField(key, id);

  const field = lit ? units.byId.get(lit) : undefined;
  const unit = lit ? units.byField.get(lit) : undefined;
  const target = field ? { field, unit } : undefined;
  // The outline: the unit, or the part of it that is lit when that is bytes of its own (a MAC address's vendor
  // prefix, a single flag's byte), or a header or a group whole.
  const span =
    unit && (lit === unit.id || !field?.length) ? unit : field?.length ? field : undefined;
  const header = field ? units.headerOf.get(field.id) : undefined;
  const layer = unit?.layer ?? (header === field && header ? displayLayer(header) : field?.layer);
  // Where stepping starts: the lit unit, or the first byte of anything larger.
  const here = unit?.offset ?? (field?.length ? field.offset : undefined);

  const step = (dir: number) => {
    const next = stepUnit(units, here, dir);
    if (next) lock(next.id);
  };
  const row = (dir: number) => {
    if (here === undefined) return step(dir);
    const i = Math.max(0, Math.min(data.length - 1, here + dir * perRow));
    const next = unitAt(units, i) ?? stepUnit(units, i, dir);
    if (next) lock(next.id);
  };
  const onKeyDown = (e: KeyboardEvent) =>
    runKey(e, {
      ArrowRight: () => step(1),
      ArrowLeft: () => step(-1),
      ArrowDown: () => row(1),
      ArrowUp: () => row(-1),
      Home: () => units.list[0] && lock(units.list[0].id),
      End: () => {
        const last = units.list.at(-1);
        if (last) lock(last.id);
      },
      Escape: () => !!lit && lock(null),
    });
  const pick = (i: number) => {
    const id = units.point[i] ?? null;
    lock(id && id !== locked ? id : null);
  };

  const segs = segmentsOf(p, data.length);
  const statusId = `${key}-readout`;

  return (
    <div
      ref={host}
      className="pk-bytes-deck"
      data-wide={wide ? "" : undefined}
      style={
        {
          "--pk-mx-size": `${(12.5 * grow).toFixed(1)}px`,
          "--pk-ro-width": `${readout.toFixed(0)}px`,
          // Side by side, the deck is as wide as the dump and the decoder, and the strip spans just that.
          "--pk-deck-width": wide ? `${(natural * grow + GAP + readout).toFixed(0)}px` : "none",
        } as CSSProperties
      }
    >
      {p.plain ? (
        <div className="pk-bytes-top">
          <SegmentedControl
            label="Show the bytes"
            options={[
              { value: "wire", label: "On the wire" },
              { value: "plain", label: "Decrypted" },
            ]}
            value={mode}
            onValueChange={(v) => setMode(v === "plain" ? "plain" : "wire")}
            hint="The QUIC Initial's header protection removed and payload decrypted, at the same offsets."
          />
        </div>
      ) : null}
      <Strip
        segs={segs}
        litId={lit}
        layers={index.layer}
        length={data.length}
        lit={span ? [span.offset, span.length] : undefined}
        activeHeader={header?.id}
        onPreview={(id) => preview(id)}
        onLeave={leave}
        onLock={(id) => lock(id === locked ? null : id)}
      />
      <div className="pk-bytes-main">
        <Matrix
          data={data}
          layers={index.layer}
          block={units.block}
          perRow={perRow}
          lit={span ? [span.offset, span.length] : undefined}
          tagLayer={layer}
          pinned={!!lit && lit === locked}
          follow={!pointing}
          bootKey={`${key}:${mode}`}
          onPoint={(i) => preview(units.point[i] ?? null)}
          onLeave={leave}
          onPick={pick}
          onKeyDown={onKeyDown}
          label={`Bytes of packet ${p.n}. The arrow keys step from field to field; each lights in the dissection.`}
          describedBy={statusId}
        />
        <BytesReadout
          id={statusId}
          units={units}
          target={target}
          pinned={!!lit && lit === locked}
          data={data}
          onStep={step}
          onRelease={() => lock(null)}
          onLock={lock}
        />
      </div>
    </div>
  );
}

/**
 * The headers in byte order, each as wide as its bytes (and never narrower than its name), in its layer's colour.
 * Pointing at one scans the whole header; a click locks it. The targeted field shows on its header's band.
 */
function Strip({
  segs,
  litId,
  layers,
  length,
  lit,
  activeHeader,
  onPreview,
  onLeave,
  onLock,
}: {
  segs: Segment[];
  litId: string | null;
  layers: readonly (string | undefined)[];
  length: number;
  lit?: [number, number];
  activeHeader?: string;
  onPreview: (id: string) => void;
  onLeave: () => void;
  onLock: (id: string) => void;
}) {
  if (!length) return null;
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  return (
    <ol className="pk-strip" aria-label="Headers, in the order their bytes are sent">
      {segs.map((s) => {
        const h = s.header;
        const on = !!h && h.id === activeHeader;
        // The layers inside the segment, as runs: a QUIC header's encrypted payload shows as such.
        const runs: { layer?: string; start: number; length: number }[] = [];
        for (let i = s.offset; i < s.offset + s.length; i++) {
          const last = runs.at(-1);
          if (last && last.layer === layers[i]) last.length++;
          else runs.push({ layer: layers[i], start: i, length: 1 });
        }
        const mark =
          lit && lit[0] >= s.offset && lit[0] < s.offset + s.length
            ? {
                left: pct(lit[0] - s.offset, s.length),
                width: pct(Math.min(lit[1], s.offset + s.length - lit[0]), s.length),
              }
            : undefined;
        const body = (
          <>
            <span className="pk-seg-band" aria-hidden>
              {runs.map((r) => (
                <i
                  key={r.start}
                  data-layer={r.layer}
                  style={{
                    left: pct(r.start - s.offset, s.length),
                    width: pct(r.length, s.length),
                  }}
                />
              ))}
              {mark ? <b style={mark} /> : null}
            </span>
            <span className="pk-seg-name">{s.label}</span>
            <span className="pk-seg-meta">
              {s.layer ? <span className="pk-seg-layer">{LAYER_NAMES[s.layer]} · </span> : null}
              {s.length} B
            </span>
          </>
        );
        return (
          <li
            key={s.offset}
            className="pk-seg"
            data-layer={s.layer}
            data-on={on ? "" : undefined}
            style={{ flexGrow: s.length }}
          >
            {h ? (
              <button
                type="button"
                aria-pressed={h.id === litId}
                title={`${h.name}: bytes ${s.offset}–${s.offset + s.length - 1}`}
                onPointerEnter={() => onPreview(h.id)}
                onPointerLeave={onLeave}
                onClick={() => onLock(h.id)}
              >
                {body}
              </button>
            ) : (
              <span className="pk-seg-gap">{body}</span>
            )}
          </li>
        );
      })}
      <li className="pk-strip-total">{length} bytes</li>
    </ol>
  );
}

export const bytes = definePacketPane("bytes", {
  // "#4", as the dissection heads a packet: short enough for three tabs under the packet in the course.
  title: ({ n }) => `Bytes · #${n}`,
  icon: Binary,
  width: { min: 300, comfortable: 600, max: 1100 },
  height: { min: 200 },
  className: "pk-bytes",
  Body: Dump,
});
