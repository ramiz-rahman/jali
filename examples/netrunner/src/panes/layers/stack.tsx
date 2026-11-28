/**
 * The layers as a stack (see model.ts): one row per layer of wrapping, the letter on top and the frame as it
 * leaves at the bottom, every row on the same byte axis. Under the frame is the physical layer, the frame as signal;
 * any other OSI layer the packet leaves empty is a faint lane in its place, so the stack reads 7 down to 1. Each row is its header in its layer's colour, then what it
 * carries, outlined: so a header's bytes in one row sit inside the outline of every row below it.
 *
 * Pointing at a row scans it: a beam drops from its header through the rows under it to the axis, showing that
 * those rows carry it as plain payload, and the readout under the stack says what it is, where it is addressed and
 * who on the way reads it. A click locks it; the arrow keys move up and down the stack (and across, where packets
 * share a row); Escape lets go. A new packet wraps in from the top, one header at a time.
 */
import { Lock } from "lucide-react";
import { Fragment, useRef, type CSSProperties, type KeyboardEvent } from "react";
import type { Header } from "#src/packets/types.ts";
import { useDecoded, useFxLevel } from "#src/ui/lib/motion.ts";
import { runKey } from "#src/ui/lib/keys.ts";
import { axisPos, BAND_NAMES, osiText, type Span, type StackModel, type StackNode } from "./model";
import { caveatOf, jobOf, linesOf, readerOf } from "./roles";

const fmt = (n: number) => n.toLocaleString("en");

/** The width between two byte offsets on the axis. */
const span = (m: StackModel, from: number, to: number) =>
  `calc(${axisPos(m.cuts, m.total, to)} - ${axisPos(m.cuts, m.total, from)})`;

/** The layer colour a node is drawn in: a letter sealed by its header is in the sealed colour, a layer with no header in none. */
const tint = (n: StackNode) => (n.ghost ? "none" : n.kind === "sealed" ? "crypt" : n.band);

export function Stack({
  model,
  shown,
  picked,
  bootKey,
  onHover,
  onPick,
}: {
  model: StackModel;
  /** The node scanned or locked. */
  shown: StackNode;
  /** The locked node, if any. */
  picked: string | null;
  /** Changes with the packet: the stack wraps in again. */
  bootKey: string;
  onHover: (id: string | null) => void;
  onPick: (id: string | null) => void;
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const m = model;
  // The innermost row on top: the letter, then each header wrapped around it, down to the frame and its signal.
  const order = [...m.lanes].reverse();
  const top = order.length;
  const laneOf = new Map(m.lanes.flatMap((lane, i) => lane.map((n) => [n.id, i] as const)));
  const lane = (n: StackNode) => laneOf.get(n.id) ?? 0;
  const rowOf = (n: StackNode) => top - 1 - lane(n);
  const pos = (b: number) => axisPos(m.cuts, m.total, b);
  const focusable = picked && laneOf.has(picked) ? picked : shown.id;

  const go = (n: StackNode | undefined) => {
    if (!n) return;
    onPick(n.id);
    buttons.current.get(n.id)?.focus();
  };
  const near = (row: StackNode[] | undefined, from: StackNode) =>
    row?.find((n) => n.from < from.to && n.to > from.from) ?? row?.[0];
  const onKeyDown = (e: KeyboardEvent) => {
    const at = lane(shown);
    const row = m.lanes[at] ?? [];
    const i = row.indexOf(shown);
    runKey(e, {
      ArrowUp: () => go(near(m.lanes[at + 1], shown)),
      ArrowDown: () => go(near(m.lanes[at - 1], shown)),
      ArrowLeft: () => go(row[i - 1]),
      ArrowRight: () => go(row[i + 1]),
      Home: () => go(m.lanes.at(-1)?.[0]),
      End: () => go(m.lanes[0]?.[0]),
      Escape: () => !!picked && onPick(null),
    });
  };

  const beamFrom = shown.from;
  const beamTo = shown.from + shown.head;

  return (
    <div
      key={bootKey}
      className="pk-lyr"
      role="group"
      aria-label="The packet's layers, the letter on top and the frame on the wire at the bottom"
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home End Escape"
      style={{ "--cols": m.cuts.length - 1, "--rows": top } as CSSProperties}
      onPointerLeave={() => onHover(null)}
      onKeyDown={onKeyDown}
    >
      {order.map((row, r) => {
        const first = row[0]!;
        const names = [...new Set(row.map((n) => n.name))];
        const many = row.length > 1 && names.length === 1 ? ` ×${row.length}` : "";
        const on = row.includes(shown);
        return (
          <div
            key={first.id}
            className="pk-lyr-row"
            data-ghost={first.kind === "absent" ? "" : undefined}
            data-on={on ? "" : undefined}
            data-above={r < rowOf(shown) ? "" : undefined}
            style={{ gridRow: r + 1, "--r": r } as CSSProperties}
          >
            {/* The row's name, for the pointer: the keys reach the same rows through their blocks. */}
            <div
              className="pk-lyr-gut"
              data-layer={tint(first)}
              aria-hidden
              onPointerEnter={() => onHover(first.id)}
              onClick={() => onPick(first.id === picked ? null : first.id)}
            >
              <span className="pk-lyr-osi">{osiText(first.osi)}</span>
              <span className="pk-lyr-name">
                {names.join(" · ")}
                {many}
              </span>
            </div>
            <div className="pk-lyr-track">
              {row.map((n) => (
                <button
                  key={n.id}
                  ref={(el) => {
                    if (el) buttons.current.set(n.id, el);
                    else buttons.current.delete(n.id);
                  }}
                  type="button"
                  className="pk-lyr-node"
                  data-layer={tint(n)}
                  data-on={n === shown ? "" : undefined}
                  aria-pressed={n.id === picked}
                  aria-label={nodeLabel(n)}
                  tabIndex={n.id === focusable ? 0 : -1}
                  style={{ left: pos(n.from), width: span(m, n.from, n.to) }}
                  onPointerEnter={() => onHover(n.id)}
                  onClick={() => onPick(n.id === picked ? null : n.id)}
                >
                  {/* A space after each run, which draws nothing between placed boxes, keeps "20 B 1,440 B" apart
                      for anything that reads the text. */}
                  {n.spans.map((s) => (
                    <Fragment key={s.from}>
                      <span
                        className="pk-lyr-span"
                        data-kind={s.kind}
                        style={{
                          left: `calc(${pos(s.from)} - ${pos(n.from)})`,
                          width: span(m, s.from, s.to),
                        }}
                      >
                        {s.kind === "sealed" ? (
                          <Lock aria-hidden size={12} strokeWidth={2.5} />
                        ) : null}
                        <span>
                          {s.kind === "pad" ? (
                            "pad"
                          ) : s.kind === "absent" ? (
                            "empty"
                          ) : s.kind === "inside" || s.kind === "signal" ? (
                            spanText(s)
                          ) : (
                            <>
                              {fmt(s.to - s.from)}
                              <small> B</small>
                            </>
                          )}
                        </span>
                      </span>{" "}
                    </Fragment>
                  ))}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      {/* The beam: the shown header's bytes, carried as payload by every row under it, down to the wire. An empty
          layer has no bytes to drop. */}
      {beamTo > beamFrom ? (
        <div
          className="pk-lyr-beam"
          data-layer={tint(shown)}
          aria-hidden
          style={{ gridRow: `${rowOf(shown) + 2} / ${top + 2}` }}
        >
          <i style={{ left: pos(beamFrom), width: span(m, beamFrom, beamTo) }} />
        </div>
      ) : null}

      <div className="pk-lyr-axis" aria-hidden style={{ gridRow: top + 1 }}>
        <div className="pk-lyr-ticks">
          {m.cuts.map((c) => (
            <i key={c} style={{ left: pos(c) }} />
          ))}
          <b
            hidden={beamTo === beamFrom}
            data-layer={tint(shown)}
            style={
              {
                "--mid": `calc(${pos(beamFrom)} + ${span(m, beamFrom, beamTo)} / 2)`,
              } as CSSProperties
            }
          >
            {beamTo - beamFrom === 1 ? `byte ${beamFrom}` : `bytes ${beamFrom}–${beamTo - 1}`}
          </b>
        </div>
      </div>
    </div>
  );
}

function nodeLabel(n: StackNode): string {
  const where = `${BAND_NAMES[n.band]} layer, OSI ${osiText(n.osi)}`;
  if (n.kind === "absent") return `${n.name}, ${where}: empty in this packet`;
  // The name carries the block's own words, in order, so a person using speech can say what they see (WCAG 2.5.3).
  const shown = n.spans.map(spanText).join(", ");
  if (n.kind !== "header") return `${n.name}, ${where}: ${shown}`;
  return `${n.name}, ${where}: header ${shown}${n.inside ? "" : ", nothing inside"}`;
}

/** What a block shows for one of its runs. */
function spanText(s: Span): string {
  if (s.kind === "pad") return "pad";
  if (s.kind === "absent") return "empty";
  if (s.kind === "signal") return `${fmt(s.to - s.from)} B as signal`;
  return s.kind === "inside" ? `${fmt(s.to - s.from)} B inside` : `${fmt(s.to - s.from)} B`;
}

/**
 * What the shown row is: its name and place in the models, what it does, its address label (each field lights in the
 * dissection and the bytes), who on the way reads it, and where it doesn't fit the models' rows.
 */
export function LayerReadout({
  id,
  node,
  stack,
  locked,
  lit,
  onField,
}: {
  id: string;
  node: StackNode;
  stack: Header[];
  locked: boolean;
  lit: string | null;
  onField: (id: string) => void;
}) {
  const name = useDecoded(node.name, useFxLevel() === "full");
  const label = node.header && node.kind === "header" ? linesOf(node.header) : [];
  const caveat = caveatOf(node);
  const reader = readerOf(node, stack);
  const size =
    node.kind === "absent"
      ? "empty in this packet"
      : node.kind === "signal"
        ? `${fmt(node.head)} B as signal`
        : node.kind !== "header" || (node.band === "app" && !node.inside)
          ? `${fmt(node.head)} B${node.kind === "sealed" ? ", sealed" : ""}`
          : `${fmt(node.head)} B header · ${node.inside ? `${fmt(node.inside)} B inside` : "nothing inside"}`;
  return (
    <section
      id={id}
      className="pk-lyr-ro"
      data-layer={tint(node)}
      data-locked={locked ? "" : undefined}
      aria-live="polite"
      aria-labelledby={`${id}-name`}
    >
      <header className="pk-lyr-ro-head">
        <h4 id={`${id}-name`}>{name}</h4>
        <span className="pk-lyr-ro-where">
          {node.ghost ? "" : `${BAND_NAMES[node.band]} · `}OSI {osiText(node.osi)}
        </span>
        <span className="pk-lyr-ro-size">{size}</span>
      </header>
      {jobOf(node) ? <p className="pk-lyr-ro-job">{jobOf(node)}</p> : null}
      {label.length ? (
        <dl className="pk-lyr-ro-label">
          {label.map(({ k, f, value, note }, i) => (
            <div
              key={f.id}
              data-from={k.startsWith("From") && label[i + 1]?.k.startsWith("To") ? "" : undefined}
            >
              <dt>{k}</dt>
              <dd>
                <button
                  type="button"
                  className="pk-lyr-field"
                  aria-pressed={lit === f.id}
                  aria-label={`${k}: ${value}${note ? `, ${note}` : ""}`}
                  title={f.why ?? f.name}
                  onPointerEnter={() => onField(f.id)}
                  onFocus={() => onField(f.id)}
                  onClick={() => onField(f.id)}
                >
                  {value}
                </button>
                {note ? <small>{note}</small> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <dl className="pk-lyr-ro-notes">
        {reader ? (
          <div>
            <dt>Read by</dt>
            <dd>{reader}</dd>
          </div>
        ) : null}
        {node.pad ? (
          <div>
            <dt>Padding</dt>
            <dd>
              {fmt(node.pad)} B of filler at the end: Ethernet won't send a frame shorter than 60
              bytes.
            </dd>
          </div>
        ) : null}
        {caveat ? (
          <div>
            <dt>{caveat.label}</dt>
            <dd>{caveat.text}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
