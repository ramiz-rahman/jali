/**
 * The bytes pane's readout: what the targeted bytes are, and how they are read. In order: where it sits (the
 * header and the fields around it), its name, its bytes with what each one reads as, its value once, the bits of
 * anything packed into them a row a field, the one line on why it matters, and where in the packet it is.
 *
 * A header or a group (TCP's options, a TLS extension) lists what it holds instead, each a button that locks on to
 * it, so the strip over the dump is a way in.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { valueParts } from "#src/packets/fields.ts";
import type { Field } from "#src/packets/types.ts";
import { useDecoded, useFxLevel } from "#src/ui/lib/motion.ts";
import { bigOf, charOf, decode, type Decoding } from "./decode";
import { pathNames, unitsIn, type Unit, type Units } from "./units";

const hex2 = (n: number) => n.toString(16).padStart(2, "0");

/** How many bytes the readout spells out before it says how many more there are. */
const SHOWN = 8;

export interface Target {
  /** The lit field. */
  field: Field;
  /** Its unit, when it is in one: then the readout is the unit's, with the lit field picked out among its parts. */
  unit?: Unit;
}

export function BytesReadout({
  id,
  units,
  target,
  pinned,
  data,
  onStep,
  onRelease,
  onLock,
}: {
  id: string;
  units: Units;
  target?: Target;
  pinned: boolean;
  data: Uint8Array;
  onStep: (dir: number) => void;
  onRelease: () => void;
  onLock: (id: string) => void;
}) {
  // A part picked out in the dissection (a flag) may be far down the bit rows: bring it into view.
  const box = useRef<HTMLElement>(null);
  const focusId = target?.unit && target.field.id !== target.unit.id ? target.field.id : undefined;
  useLayoutEffect(() => {
    if (focusId) box.current?.querySelector("[data-focus]")?.scrollIntoView({ block: "nearest" });
  }, [focusId]);

  const nav = (
    <span className="pk-ro-nav">
      <button
        type="button"
        className="pk-ro-btn"
        onClick={() => onStep(-1)}
        aria-label="Previous field"
        title="Previous field (←)"
      >
        <ChevronLeft size={15} aria-hidden />
      </button>
      <button
        type="button"
        className="pk-ro-btn"
        onClick={() => onStep(1)}
        aria-label="Next field"
        title="Next field (→)"
      >
        <ChevronRight size={15} aria-hidden />
      </button>
      {pinned && target ? (
        <button
          type="button"
          className="pk-ro-btn"
          onClick={onRelease}
          aria-label="Let go of this field"
          title="Let go (Esc)"
        >
          <X size={15} aria-hidden />
        </button>
      ) : null}
    </span>
  );

  if (!target) {
    return (
      <section className="pk-ro" data-idle="" aria-labelledby={`${id}-title`}>
        <div className="pk-ro-head">
          <h3 id={`${id}-title`} className="pk-ro-kicker">
            Decoder
          </h3>
          {nav}
        </div>
        <p className="pk-ro-idle">
          Point at any byte to see the field it belongs to and how it reads. Click to hold it, then
          step with the arrow keys.
        </p>
      </section>
    );
  }

  return (
    <section
      ref={box}
      className="pk-ro"
      data-pinned={pinned ? "" : undefined}
      data-layer={target.unit?.layer ?? target.field.layer}
      aria-labelledby={`${id}-title`}
    >
      <Body {...{ id, units, target, data, onLock, nav }} />
    </section>
  );
}

function Body({
  id,
  units,
  target,
  data,
  onLock,
  nav,
}: {
  id: string;
  units: Units;
  target: Target;
  data: Uint8Array;
  onLock: (id: string) => void;
  nav: ReactNode;
}) {
  const { field, unit } = target;
  const fields = unit ? unit.fields : [field];
  const one = fields.length === 1 ? fields[0] : undefined;
  // A part of the unit, picked out: the SYN flag, a MAC address's vendor prefix.
  const focus = unit && field.id !== unit.id ? field : undefined;
  const span = unit ?? field;
  const header = units.headerOf.get(field.id);
  const isHeader = header === field;
  const path = [
    ...(header && !isHeader ? [header.short] : []),
    ...pathNames(units, fields[0] ?? field),
  ];
  // A header or a group lists what it holds; a unit shows its bytes being read.
  const holds = unit ? [] : unitsIn(units, field);
  const bytes = data.subarray(span.offset, span.offset + span.length);
  const { main, note: gloss = "" } = one ? valueParts(one.value) : { main: "" };
  const d = unit ? decode(fields, bytes, span.offset, main) : undefined;
  // Say it once: an address or a checksum written out in hex is its bytes, already shown.
  const isRaw = !!d && rawHex(main, bytes);
  const value = useDecoded(isRaw ? "" : main, useFxLevel() === "full");
  const why =
    focus?.why ??
    one?.why ??
    (fields
      .flatMap((f) => f.children ?? [])
      .filter((f) => f.why && f.value === "Set")
      .map((f) => `${f.name}: ${f.why}`)
      .join(" ") ||
      undefined);
  const number = d?.number && !gloss.includes(d.number) ? d.number : undefined;

  // The value goes on the bytes' line when it is short, as what they make: c6 33 64 0a = 198.51.100.10.
  const inline = !!d && !isRaw && !number && !!main && main.length <= 20 && !d.bits;
  const result = number ?? (inline ? value : undefined);

  return (
    <>
      <div className="pk-ro-head">
        <div className="pk-ro-name">
          <p className="pk-ro-kicker">
            {path.length ? (
              path.map((x, k) => <span key={k}>{x}</span>)
            ) : (
              <span>{isHeader ? "Header" : "Field"}</span>
            )}
          </p>
          <h3 id={`${id}-title`} className="pk-ro-title">
            {unit ? unit.title : field.name}
          </h3>
        </div>
        {nav}
      </div>

      {d ? (
        <div className="pk-ro-read">
          <Tiles bytes={bytes} d={d} offset={span.offset} focus={focus} />
          {result ? (
            <p className="pk-ro-result" title={number ? "The bytes read as one number" : undefined}>
              <span className="pk-ro-eq" aria-hidden>
                =
              </span>
              <span aria-hidden>{result}</span>
              <span className="pk-sr">{number ?? main}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {(main && !isRaw && !inline) || gloss ? (
        <div className="pk-ro-meaning">
          {main && !isRaw && !inline ? (
            <p className="pk-ro-value">
              <span aria-hidden>{value}</span>
              <span className="pk-sr">{main}</span>
            </p>
          ) : null}
          {gloss ? <p className="pk-ro-gloss">{gloss}</p> : null}
        </div>
      ) : null}

      {d?.bits ? (
        <ol className="pk-ro-bits" aria-label="Bit by bit">
          {d.bits.rows.map((r) => {
            const v = valueParts(r.field.value).main;
            const flag = v === "Set" || v === "Not set";
            return (
              <li key={r.field.id}>
                <button
                  type="button"
                  data-focus={r.field.id === focus?.id ? "" : undefined}
                  data-set={r.set ? "" : undefined}
                  aria-pressed={r.field.id === focus?.id}
                  onClick={() => onLock(r.field.id)}
                >
                  <code aria-hidden>{r.pattern}</code>
                  <span
                    className="pk-ro-bit-name"
                    style={{ paddingInlineStart: `${r.depth * 12}px` }}
                  >
                    {r.field.name}
                  </span>
                  <span className="pk-ro-bit-value">{flag ? (r.set ? "1" : "0") : v}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {holds.length ? (
        <ol className="pk-ro-holds" aria-label={`In ${field.name}`}>
          {holds.map((u) => {
            const f = u.fields[0]!;
            const v = valueParts(f.value).main;
            return (
              <li key={u.id}>
                <button type="button" onClick={() => onLock(u.id)}>
                  <span>{u.title}</span>
                  {u.fields.length === 1 && v ? <span>{v}</span> : null}
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {why ? <p className="pk-ro-why">{why}</p> : null}

      <p className="pk-ro-where">
        {span.length
          ? `${span.length === 1 ? "1 byte" : `${span.length} bytes`} from offset ${span.offset} (0x${hex2(span.offset).padStart(4, "0")})`
          : "No bytes on this packet: worked out from earlier ones"}
      </p>
    </>
  );
}

/** The bytes, each with what it reads as under it. */
function Tiles({
  bytes,
  d,
  offset,
  focus,
}: {
  bytes: Uint8Array;
  d: Decoding;
  offset: number;
  focus?: Field;
}) {
  const shown = Array.from(bytes.subarray(0, SHOWN));
  const more = bytes.length - shown.length;
  const inFocus = (k: number) =>
    !focus || (offset + k >= focus.offset && offset + k < focus.offset + focus.length);
  // A part over some of the bytes is bracketed under them: only where the bytes fit on one line.
  const spans = bytes.length <= 8 ? d.spans : [];
  return (
    <ol
      className="pk-tiles"
      data-grid={spans.length ? "" : undefined}
      style={spans.length ? { gridTemplateColumns: `repeat(${shown.length}, auto)` } : undefined}
      aria-label="Its bytes"
    >
      {shown.map((b, k) => (
        <li key={k} className="pk-tile" data-dim={inFocus(k) ? undefined : ""}>
          <b>{hex2(b)}</b>
          {d.reading !== "none" ? <i>{d.reading === "decimal" ? b : charOf(b)}</i> : null}
        </li>
      ))}
      {spans.map((s) => (
        <li
          key={s.field.id}
          className="pk-tile-span"
          data-focus={s.field.id === focus?.id ? "" : undefined}
          style={{ gridColumn: `${s.from + 1} / ${s.to + 1}` }}
        >
          {s.field.name}
        </li>
      ))}
      {more > 0 ? <li className="pk-ro-more">+{more} more</li> : null}
    </ol>
  );
}

/** The value is the bytes themselves, written out in hex: a MAC address, a checksum, a random nonce. */
function rawHex(main: string, bytes: Uint8Array): boolean {
  if (!main || !bytes.length) return false;
  const digits = main
    .replace(/^0x/i, "")
    .replace(/[:\s-]/g, "")
    .toLowerCase();
  if (!/^[0-9a-f]+$/.test(digits) || digits.length < 4) return false;
  const hex = Array.from(bytes, hex2).join("");
  return hex.startsWith(digits) || digits.startsWith(hex) || bigOf(bytes).toString(16) === digits;
}
