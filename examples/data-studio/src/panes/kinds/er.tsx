import { GitForkIcon } from "@phosphor-icons/react/dist/csr/GitFork";
import { definePane, type PaneProps } from "jali-layout/react";
import { useRef } from "react";
import type { TableInfo, TableName } from "@jali-examples/shared/data/types";
import { useCatalog } from "@jali-examples/shared/data/hooks";
import { useWidth } from "../../ui/lib/useWidth";
import { Shell } from "@jali-examples/shared/ui/atoms/states";
import { Loaded } from "@jali-examples/shared/ui/molecules/Loaded";
import "./er.css";

/** A box's width at its narrowest and widest, the gap a link crosses, and a box's head, line and foot. */
const BOX_MIN = 132,
  BOX_MAX = 200,
  GAPX = 28,
  GAPY = 12,
  HEAD = 24,
  LINE = 16,
  FOOT = 6,
  /** The columns a box lists; the rest are counted. */
  SHOWN = 5,
  /** A column name's character, in the monospace face at the caption size, and what a line keeps beside the name. */
  CHAR_W = 7,
  BESIDE = 40;

/** A table in the catalog, by name. */
const tableIn = (catalog: TableInfo[] | undefined, name: TableName) =>
  catalog?.find((t) => t.name === name);

function ErPane({ params, paused, openBeside }: PaneProps<{ table: string }>) {
  const cat = useCatalog({ paused });
  return (
    <Loaded
      queries={[cat]}
      value={tableIn(cat.data, params.table)}
      gone={`Table "${params.table}"`}
    >
      {(info) => (
        <Shell>
          <ErDiagram
            table={params.table}
            info={info}
            catalog={cat.data}
            open={(table) => openBeside(erKind({ table }))}
          />
        </Shell>
      )}
    </Loaded>
  );
}

/**
 * The table in the middle, the tables it references on the left, and those that reference it on the right. Drawn at
 * the pane's width in pixels, as the chart is, so its text keeps its size; the boxes widen with the pane, up to a
 * limit, and below their narrowest the diagram scrolls.
 */
function ErDiagram({
  table,
  info,
  catalog,
  open,
}: {
  table: TableName;
  info: TableInfo;
  catalog: TableInfo[] | undefined;
  open(table: TableName): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);
  const bw = Math.round(Math.min(BOX_MAX, Math.max(BOX_MIN, (width - GAPX * 2) / 3)));
  const out = [
    ...new Set(info.columns.filter((c) => c.references).map((c) => c.references!.table)),
  ];
  const inn = [...new Set(info.referencedBy.map((r) => r.table))].filter((t) => t !== table);
  const boxH = (t: TableName) => {
    const n = tableIn(catalog, t)?.columns.length ?? 0;
    return HEAD + (Math.min(SHOWN, n) + (n > SHOWN ? 1 : 0)) * LINE + FOOT;
  };
  const stack = (names: TableName[]) => {
    let y = 1;
    return names.map((n) => {
      const p = { n, y, h: boxH(n) };
      y += p.h + GAPY;
      return p;
    });
  };
  const L = stack(out),
    R = stack(inn);
  const centerH = boxH(table);
  const bottom = (s: { y: number; h: number }[]) => (s.at(-1) ? s.at(-1)!.y + s.at(-1)!.h : 0);
  const H = Math.max(bottom(L), bottom(R), centerH) + 2;
  const cy = Math.round((H - centerH) / 2);
  const W = bw * 3 + GAPX * 2,
    cx = bw + GAPX,
    rx = cx + bw + GAPX;
  const link = (x1: number, y1: number, x2: number, y2: number, key: string) => (
    <path
      key={key}
      className="er-link"
      d={`M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`}
    />
  );
  const box = (t: TableName, x: number, y: number, h: number, current = false) => (
    <ErBox
      key={t + x}
      info={tableIn(catalog, t)}
      name={t}
      x={x}
      y={y}
      w={bw}
      h={h}
      current={current}
      onOpen={() => open(t)}
    />
  );

  return (
    <div className="er">
      <div ref={ref}>
        {width > 0 && (
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Relations around ${table}`}
          >
            {L.map((p) => link(bw, p.y + p.h / 2, cx, cy + centerH / 2, "l" + p.n))}
            {R.map((p) => link(cx + bw, cy + centerH / 2, rx, p.y + p.h / 2, "r" + p.n))}
            {L.map((p) => box(p.n, 0, p.y, p.h))}
            {box(table, cx, cy, centerH, true)}
            {R.map((p) => box(p.n, rx, p.y, p.h))}
          </svg>
        )}
      </div>
      {out.length + inn.length === 0 && <div className="pk-meta">This table has no relations.</div>}
    </div>
  );
}

/**
 * One table: its name in the head, then its first columns, a key's kind in the app's own words (PK, FK) at the right
 * of its line, as the grid's headers and the structure say it. Another table opens its own diagram on a click.
 */
function ErBox({
  info,
  name,
  x,
  y,
  w,
  h,
  current,
  onOpen,
}: {
  info: TableInfo | undefined;
  name: TableName;
  x: number;
  y: number;
  w: number;
  h: number;
  current: boolean;
  onOpen(): void;
}) {
  const columns = info?.columns ?? [];
  const more = columns.length - SHOWN;
  // A name longer than the line holds is cut short, so it never runs into its key; its title has it whole.
  const fit = Math.floor((w - BESIDE) / CHAR_W);
  return (
    <g
      transform={`translate(${x + 0.5},${y + 0.5})`}
      className={`er-box${current ? " is-current" : ""}`}
      onClick={current ? undefined : onOpen}
    >
      <rect className="er-fill" width={w - 1} height={h - 1} rx={6} />
      <path
        className="er-head"
        d={`M0,6 a6,6 0 0 1 6,-6 h${w - 13} a6,6 0 0 1 6,6 v${HEAD - 6} h${-(w - 1)} z`}
      />
      <line className="er-rule" x1={0} x2={w - 1} y1={HEAD} y2={HEAD} />
      <text className="er-name" x={10} y={HEAD / 2} dominantBaseline="central">
        {name}
      </text>
      {columns.slice(0, SHOWN).map((c, i) => {
        const key = c.primaryKey ? "PK" : c.references ? "FK" : null;
        const at = HEAD + LINE * i + LINE / 2 + 3;
        return (
          <g key={c.name} className={key ? "is-key" : undefined}>
            <text className="er-col" x={10} y={at} dominantBaseline="central">
              {c.name.length > fit ? `${c.name.slice(0, fit - 1)}…` : c.name}
              {c.name.length > fit && <title>{c.name}</title>}
            </text>
            {key && (
              <text
                className="er-key"
                x={w - 11}
                y={at}
                dominantBaseline="central"
                textAnchor="end"
              >
                {key}
              </text>
            )}
          </g>
        );
      })}
      {more > 0 && (
        <text
          className="er-more"
          x={10}
          y={HEAD + LINE * SHOWN + LINE / 2 + 3}
          dominantBaseline="central"
        >
          {more} more
        </text>
      )}
      <rect className="er-frame" width={w - 1} height={h - 1} rx={6} />
    </g>
  );
}

export const erKind = definePane("er", {
  params: { table: String },
  title: ({ table }) => `${table} relations`,
  icon: GitForkIcon,
  width: { min: 400, comfortable: 560 },
  height: { min: 240 },
  Component: ErPane,
});
