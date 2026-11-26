/**
 * The bytes as a grid: offset, hex and text. Every field's bytes sit on a block of their layer's colour, with a
 * break where the next field starts, so a packet's structure reads before anything is pointed at: here a six-byte
 * address, there a two-byte port, then a line of text.
 *
 * The targeted field is drawn round with one outline, however many rows it runs over, and the rest steps back. A
 * new packet decodes in with a sweep down the grid. The rows are memoised on the part of the target they hold, so
 * moving the target redraws only the rows it leaves and enters.
 */
import {
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { printable } from "#src/packets/bytes.ts";
import type { Layer } from "#src/packets/types.ts";

const hex2 = (n: number) => n.toString(16).padStart(2, "0");

interface Piece {
  l: number;
  r: number;
  t: number;
  b: number;
}

/** How far the outline stands off the bytes. */
const PAD = 3;

/**
 * The outline round a run of bytes, from one box a row: one shape while the rows overlap, a new one where they
 * don't (a field that ends a row and starts the next on its left).
 */
export function outline(pieces: Piece[]): string {
  const groups: Piece[][] = [];
  for (const p of pieces) {
    const g = groups.at(-1);
    const last = g?.at(-1);
    if (g && last && p.l < last.r && last.l < p.r) g.push(p);
    else groups.push([p]);
  }
  return groups
    .map((g) => {
      const pts: [number, number][] = [];
      const top = g[0]!;
      pts.push([top.l - PAD, top.t - PAD], [top.r + PAD, top.t - PAD]);
      g.forEach((p, k) => {
        const next = g[k + 1];
        const bottom = next ? p.b : p.b + PAD;
        pts.push([p.r + PAD, bottom]);
        if (next) pts.push([next.r + PAD, bottom]);
      });
      const last = g.at(-1)!;
      pts.push([last.l - PAD, last.b + PAD]);
      for (let k = g.length - 1; k > 0; k--) {
        const p = g[k]!;
        pts.push([p.l - PAD, p.t], [g[k - 1]!.l - PAD, p.t]);
      }
      const d = pts.map(([x, y], k) => `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`);
      return `${d.join(" ")} Z`;
    })
    .join(" ");
}

export function Matrix({
  data,
  layers,
  block,
  perRow,
  lit,
  tagLayer,
  pinned,
  follow,
  bootKey,
  onPoint,
  onLeave,
  onPick,
  onKeyDown,
  label,
  describedBy,
}: {
  data: Uint8Array;
  /** Each byte's layer. */
  layers: readonly (Layer | undefined)[];
  /** Each byte's block: a field's bytes are one, and the colour breaks where it changes. -1 for none. */
  block: readonly number[];
  perRow: number;
  /** The targeted bytes: offset and length. */
  lit?: [number, number];
  tagLayer?: Layer;
  /** Held, not just pointed at: the outline is drawn firmer. */
  pinned: boolean;
  /** Scroll the target into view when it moves (not while the pointer is the one moving it). */
  follow: boolean;
  /** Changes when the bytes are new: they decode in again. */
  bootKey: string;
  onPoint: (i: number) => void;
  onLeave: () => void;
  onPick: (i: number) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  label: string;
  describedBy: string;
}) {
  const well = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<{ d: string; top: number; bottom: number } | null>(null);
  const [litFrom, litLen] = lit ?? [0, 0];

  // The outline, measured from the cells: a box a row, joined into one shape.
  useLayoutEffect(() => {
    const el = well.current;
    if (!el || !litLen) {
      setShape(null);
      return;
    }
    const measure = () => {
      const last = Math.min(litFrom + litLen, data.length) - 1;
      const base = el.getBoundingClientRect();
      const rect = (i: number) =>
        el.querySelector<HTMLElement>(`.pk-c[data-i="${i}"]`)?.getBoundingClientRect();
      const pieces: Piece[] = [];
      for (let r = Math.floor(litFrom / perRow); r <= Math.floor(last / perRow); r++) {
        const a = rect(Math.max(litFrom, r * perRow));
        const b = rect(Math.min(last, r * perRow + perRow - 1));
        if (a && b)
          pieces.push({
            l: a.left - base.left,
            r: b.right - base.left,
            t: a.top - base.top,
            b: b.bottom - base.top,
          });
      }
      if (!pieces.length) return setShape(null);
      setShape({ d: outline(pieces), top: pieces[0]!.t, bottom: pieces.at(-1)!.b });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [litFrom, litLen, perRow, data]);

  // Keep the target in view when the keys or the dissection move it.
  useLayoutEffect(() => {
    const box = well.current?.parentElement;
    if (!follow || !shape || !box) return;
    const at = well.current?.offsetTop ?? 0;
    const top = at + shape.top - 28;
    const bottom = at + shape.bottom + 28;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight)
      box.scrollTop = Math.min(top, bottom - box.clientHeight);
  }, [follow, shape]);

  const byteOf = (e: { target: EventTarget }) => {
    const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i;
    return i === undefined ? undefined : Number(i);
  };
  const point = (e: PointerEvent) => {
    const i = byteOf(e);
    if (i !== undefined) onPoint(i);
  };

  const rows: number[] = [];
  for (let o = 0; o < data.length; o += perRow) rows.push(o);
  const litEnd = litFrom + litLen;

  return (
    <div
      className="pk-mx"
      role="group"
      tabIndex={0}
      aria-label={label}
      aria-describedby={describedBy}
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End Escape"
      data-dim={litLen ? "" : undefined}
      onKeyDown={onKeyDown}
    >
      <div
        key={bootKey}
        ref={well}
        className="pk-mx-well"
        data-boot=""
        onPointerOver={point}
        onPointerLeave={onLeave}
        onClick={(e) => {
          const i = byteOf(e);
          if (i !== undefined) onPick(i);
        }}
      >
        {rows.map((o) => {
          const from = Math.max(litFrom, o);
          const to = Math.min(litEnd, o + perRow);
          return (
            <Row
              key={o}
              o={o}
              data={data}
              layers={layers}
              block={block}
              perRow={perRow}
              onFrom={litLen && from < to ? from : 0}
              onTo={litLen && from < to ? to : 0}
            />
          );
        })}
        <i className="pk-mx-sweep" aria-hidden />
        {shape ? (
          <svg
            className="pk-outline"
            data-layer={tagLayer}
            data-pinned={pinned ? "" : undefined}
            aria-hidden
          >
            <path d={shape.d} />
          </svg>
        ) : null}
      </div>
    </div>
  );
}

/** One row of the dump, with the part of the target it holds: `onFrom` to `onTo`, both 0 for none. */
const Row = memo(function Row({
  o,
  data,
  layers,
  block,
  perRow,
  onFrom,
  onTo,
}: {
  o: number;
  data: Uint8Array;
  layers: readonly (Layer | undefined)[];
  block: readonly number[];
  perRow: number;
  onFrom: number;
  onTo: number;
}) {
  const isOn = (i: number) => i >= onFrom && i < onTo;
  const bytes = Array.from(data.subarray(o, o + perRow));
  return (
    <div className="pk-mx-row" data-on={onTo ? "" : undefined}>
      <span className="pk-mx-off" aria-hidden>
        {o.toString(16).padStart(4, "0")}
      </span>
      <span className="pk-mx-hexes" aria-hidden>
        {bytes.map((b, k) => {
          const i = o + k;
          const u = block[i] ?? -1;
          return (
            <span
              key={i}
              className="pk-c"
              data-i={i}
              data-layer={layers[i]}
              data-block={u >= 0 ? (u % 2 ? "b" : "a") : undefined}
              data-fs={k === 0 || block[i - 1] !== u ? "" : undefined}
              data-fe={k === perRow - 1 || block[i + 1] !== u ? "" : undefined}
              data-half={perRow === 16 && k === 8 ? "" : undefined}
              data-on={isOn(i) ? "" : undefined}
              style={{ "--i": i } as CSSProperties}
            >
              {hex2(b)}
            </span>
          );
        })}
      </span>
      <span className="pk-mx-ascii" aria-hidden>
        {bytes.map((b, k) => {
          const i = o + k;
          const c = printable(b);
          return (
            <span
              key={i}
              className="pk-a"
              data-i={i}
              data-layer={layers[i]}
              data-dot={c === "." && b !== 0x2e ? "" : undefined}
              data-on={isOn(i) ? "" : undefined}
            >
              {c}
            </span>
          );
        })}
      </span>
    </div>
  );
});
