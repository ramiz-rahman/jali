/**
 * The ladder's buffer: the conversation as a strip of cells, one per packet in capture order, grouped by chapter and
 * numbered as the chapters are. A cell is its packet's layer colour, yellow when TCP analysis flagged it; the packet
 * in view is lit. Press and drag along it to scrub through the conversation. The log is the keyboard's way through
 * the same packets, so the strip is for the pointer, and hidden from assistive technology.
 */
import { useRef, type PointerEvent } from "react";
import type { Arrow, Chapter } from "#src/packets/ladder.ts";
import type { Layer } from "#src/packets/types.ts";
import { pad2 } from "#src/format.ts";

/** A chapter's number, from its index: "01" for the first. */
export const chapterNumber = (k: number) => pad2(k + 1);

export function LadderBuffer({
  arrows,
  chapters,
  numbers,
  current,
  chapter,
  hover,
  futureFrom,
  layerOf,
  onPick,
  onHover,
}: {
  arrows: Arrow[];
  chapters: Chapter[];
  /** Each chapter's number in the whole conversation, when only a window of it is shown. */
  numbers?: number[];
  current: number;
  chapter: number;
  hover?: number;
  /** Replaying: the first packet the replay hasn't reached. */
  futureFrom?: number;
  layerOf: (n: number) => Layer;
  onPick: (i: number) => void;
  onHover: (n: number | undefined) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  // The cell under the pointer, or the nearest one along the strip.
  const cellAt = (x: number) => {
    let best = -1;
    let dist = Infinity;
    box.current?.querySelectorAll<HTMLElement>("[data-i]").forEach((el) => {
      const r = el.getBoundingClientRect();
      const d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (d < dist) {
        dist = d;
        best = Number(el.dataset.i);
      }
    });
    return best;
  };
  const move = (e: PointerEvent) => {
    const i = cellAt(e.clientX);
    if (i < 0) return;
    onHover(arrows[i]?.n);
    if (dragging.current && i !== current) onPick(i);
  };

  return (
    <div
      ref={box}
      className="pk-ladder-buffer"
      aria-hidden
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        const i = cellAt(e.clientX);
        if (i >= 0) onPick(i);
      }}
      onPointerMove={move}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onPointerLeave={() => onHover(undefined)}
    >
      {chapters.map((c, k) => (
        <div
          key={c.from}
          className="pk-ladder-seg"
          style={{ flexGrow: c.to - c.from + 1 }}
          data-active={k === chapter ? "" : undefined}
          title={`${chapterNumber(numbers?.[k] ?? k)} · ${c.title}`}
        >
          <div className="pk-ladder-cells">
            {arrows.slice(c.from, c.to + 1).map((a, j) => {
              const i = c.from + j;
              return (
                <span
                  key={a.n}
                  data-i={i}
                  className="pk-ladder-cell"
                  data-layer={layerOf(a.n)}
                  data-flag={a.flagged ? "" : undefined}
                  data-current={i === current ? "" : undefined}
                  data-hover={a.n === hover ? "" : undefined}
                  data-future={futureFrom !== undefined && i >= futureFrom ? "" : undefined}
                />
              );
            })}
          </div>
          <span className="pk-ladder-seg-n">{chapterNumber(numbers?.[k] ?? k)}</span>
        </div>
      ))}
    </div>
  );
}
