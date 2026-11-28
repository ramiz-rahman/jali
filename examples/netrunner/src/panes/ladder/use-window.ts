/**
 * The ladder's window: a long conversation is drawn a window of packets at a time. It moves to the packet in view when
 * that changes to one outside it, and to the top for another conversation; Earlier, Later and a replay that runs off
 * its end move it by hand (`setStart`).
 */
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { Arrow, Chapter, LadderModel, Phase } from "#src/packets/ladder.ts";

/** The most packets shown at once. */
export const WINDOW = 240;

/** The packets in view: the window's arrows, its chapters cut to it (numbered as in the whole), its round trips. */
export interface View {
  arrows: Arrow[];
  chapters: Chapter[];
  numbers: number[];
  phases: Phase[];
  start: number;
  end: number;
}

export function windowOf(model: LadderModel, start: number): View {
  const all = model.arrows.length;
  // Only the handshake's round trips are drawn: one timed elsewhere wouldn't meet as a V.
  const phases = model.rttFrom === "handshake" ? model.phases : [];
  if (all <= WINDOW)
    return {
      arrows: model.arrows,
      chapters: model.chapters,
      numbers: model.chapters.map((_, k) => k),
      phases,
      start: 0,
      end: all,
    };
  const end = Math.min(all, start + WINDOW);
  const arrows = model.arrows.slice(start, end);
  const inView = model.chapters
    .map((c, k) => ({ c, k }))
    .filter(({ c }) => c.to >= start && c.from < end);
  const ns = new Set(arrows.map((a) => a.n));
  return {
    arrows,
    chapters: inView.map(({ c }) => ({
      ...c,
      title: c.from < start ? `${c.title}, continued` : c.title,
      from: Math.max(c.from, start) - start,
      to: Math.min(c.to, end - 1) - start,
    })),
    numbers: inView.map(({ k }) => k),
    phases: phases.filter((p) => ns.has(p.from) && ns.has(p.to)),
    start,
    end,
  };
}

/**
 * Where the window starts once packet `cur` is the one in view: where it was (the top, for another conversation),
 * unless that leaves `cur` outside it; then a quarter of a window above `cur`.
 */
export function windowStart(arrows: readonly Arrow[], start: number, cur: number | undefined) {
  const i = arrows.findIndex((a) => a.n === cur);
  if (i < 0 || (i >= start && i < start + WINDOW)) return start;
  return Math.max(0, Math.min(arrows.length - WINDOW, i - Math.floor(WINDOW / 4)));
}

export function useLadderWindow(
  model: LadderModel,
  cur: number | undefined,
): { view: View; setStart: Dispatch<SetStateAction<number>> } {
  const [start, setStart] = useState(0);
  // Moved as the packet in view or the conversation changes, while rendering, so the window never draws a frame
  // without the packet in view.
  const [seen, setSeen] = useState<{ model: LadderModel; cur?: number }>({ model, cur });
  if (seen.model !== model || seen.cur !== cur) {
    setSeen({ model, cur });
    const s = windowStart(model.arrows, seen.model !== model ? 0 : start, cur);
    if (s !== start) setStart(s);
  }
  const view = useMemo(() => windowOf(model, start), [model, start]);
  return { view, setStart };
}
