/**
 * Where the ladder's rows and chapter headers landed, for the wire: measured when the log's layout changes (a
 * chapter's sentence wraps), not on every render.
 */
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { Arrow, Chapter } from "#src/packets/ladder.ts";
import type { Plan } from "./layout";

interface Geometry {
  /** Each row's centre, from the top of the log. */
  ys: number[];
  /** Each chapter header's top. */
  tops: number[];
  width: number;
  height: number;
}

const sameGeometry = (a: Geometry, b: Geometry) =>
  a.width === b.width &&
  a.height === b.height &&
  a.ys.length === b.ys.length &&
  a.ys.every((y, i) => y === b.ys[i]) &&
  a.tops.length === b.tops.length &&
  a.tops.every((y, i) => y === b.tops[i]);

/**
 * The log's geometry, with the refs it is measured from: the log (`list`), the wire's box (`wire`), each row
 * (`setRow`, by index) and each chapter header (`heads`). Measured again when the rows or their plan change, and
 * when the log resizes.
 */
export function useRowGeometry(arrows: Arrow[], chapters: Chapter[], plan: Plan) {
  const list = useRef<HTMLDivElement>(null);
  const wire = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const heads = useRef<(HTMLDivElement | null)[]>([]);
  const [geo, setGeo] = useState<Geometry>({ ys: [], tops: [], width: 0, height: 0 });
  const measure = () => {
    const el = list.current;
    if (!el) return;
    const next: Geometry = {
      ys: arrows.map((_, i) => {
        const r = rows.current[i];
        return r ? r.offsetTop + r.offsetHeight / 2 : 0;
      }),
      tops: chapters.map((_, k) => heads.current[k]?.offsetTop ?? 0),
      width: wire.current?.clientWidth ?? 0,
      height: el.offsetHeight,
    };
    setGeo((g) => (sameGeometry(g, next) ? g : next));
  };
  const remeasure = useRef(measure);
  remeasure.current = measure;
  useLayoutEffect(() => remeasure.current(), [arrows, chapters, plan]);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const ro = new ResizeObserver(() => remeasure.current());
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const setRow = useCallback((i: number, el: HTMLDivElement | null) => {
    rows.current[i] = el;
  }, []);
  return { geo, list, wire, rows, heads, setRow };
}
