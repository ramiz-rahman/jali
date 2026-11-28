import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { ChartBarIcon } from "@phosphor-icons/react/dist/csr/ChartBar";
import { CheckIcon } from "@phosphor-icons/react/dist/csr/Check";
import { definePane, type PaneProps } from "jali-layout/react";
import { optional } from "jali-layout";
import { Select } from "radix-ui";
import type { Row } from "@jali-examples/shared/data/types";
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { isLoading } from "@jali-examples/shared/data/hooks";
import { UnknownRun } from "@jali-examples/shared/data/result-store";
import { formatCompact, formatCount } from "@jali-examples/shared/panes/format";
import { Empty, Shell } from "@jali-examples/shared/panes/shared/states";
import { PaneGate } from "@jali-examples/shared/panes/shared/PaneGate";
import { useResultWindow } from "@jali-examples/shared/panes/grid/useWindow";

const MAX_BARS = 20;

/**
 * A bar chart of a query's result: the same result handle the grid reads (same cache key, so no second fetch). In a
 * layout it follows its query, which selects each result it runs (query.tsx), so it always shows the latest.
 *
 * The result handle to chart; none until the linked query has run. Results live only while the page is open, so the
 * run id stays out of the address (`link: false`): Back and Forward keep it, a reload starts without it.
 */
const chartParams = { runId: optional(String, { link: false }) };

function ChartPane({ params, paused }: PaneProps<typeof chartParams>) {
  const runId = params.runId;
  const w = useResultWindow(runId ?? "", 0, paused);
  const q = w.q;
  const rows = w.rows;
  const columns = useMemo(() => Object.keys(rows[0] ?? {}), [rows]);
  const auto = useMemo(() => pickChartColumns(rows, columns), [rows, columns]);
  const [xSel, setX] = useState<string | null>(null);
  const [ySel, setY] = useState<string | null>(null);
  // A choice holds while the result still has that column; a new result without it goes back to the automatic pick.
  const x = xSel && columns.includes(xSel) ? xSel : auto.x,
    y = ySel && columns.includes(ySel) ? ySel : auto.y;

  // A run id whose result is gone: from an earlier visit (a link, a reload), or let go to keep memory in bounds. Say
  // so, and how to get it back, rather than an error.
  if (q.error instanceof UnknownRun)
    return (
      <Shell>
        <Empty
          title={
            q.error.why === "let-go"
              ? "This chart's result was let go"
              : "This chart's result is from an earlier visit"
          }
          hint={
            q.error.why === "let-go"
              ? "Later results needed the memory. Run its query again, then choose Chart this result."
              : "Results are kept only while the page is open. Run its query again, then choose Chart this result."
          }
        />
      </Shell>
    );
  if (isLoading(q) || q.isError || !runId) {
    return <PaneGate queries={[q]} gone={!runId ? "This result" : undefined} />;
  }
  if (!rows.length)
    return (
      <Shell>
        <Empty title="Nothing to chart" hint="The result has no rows." />
      </Shell>
    );
  const numeric = columns.filter((c) => typeof rows[0]?.[c] === "number");
  if (!x || !y || !numeric.length)
    return (
      <Shell>
        <Empty title="No numeric column" hint="Charts need one number column to measure." />
      </Shell>
    );

  const data = rows
    .slice(0, MAX_BARS)
    .map((r) => ({ label: String(r[x] ?? "NULL"), value: Number(r[y] ?? 0) }));

  return (
    <Shell>
      <div className="pk-bar">
        <ColumnSelect label="Label" value={x} options={columns} onChange={setX} />
        <ColumnSelect label="Value" value={y} options={numeric} onChange={setY} />
      </div>
      <div className="pk-chart">
        <Bars data={data} label={`Bar chart of ${y} by ${x}`} />
        {rows.length > MAX_BARS && (
          <div className="pk-meta">
            Showing the first {MAX_BARS} of {formatCount(rows.length)} rows.
          </div>
        )}
      </div>
    </Shell>
  );
}

const ROW_H = 28,
  BAR_H = 16,
  AXIS_H = 20,
  VALUE_W = 56,
  CHAR_W = 7;

/** The bars, drawn at the pane's own width in pixels, so text stays its size however wide the pane is. */
function Bars({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const width = useWidth(ref);
  const max = Math.max(...data.map((d) => d.value), 0),
    min = Math.min(...data.map((d) => d.value), 0);
  const span = max - min || 1;
  const longest = Math.max(...data.map((d) => Math.min(d.label.length, 18)));
  // The labels get what their longest needs, up to a third of the width; the bars get the rest.
  const labelW = Math.round(Math.min(width / 3, longest * CHAR_W + 12));
  const plotW = Math.max(0, width - labelW - VALUE_W);
  const xOf = (v: number) => labelW + ((v - min) / span) * plotW;
  const zero = xOf(0);
  const height = data.length * ROW_H + AXIS_H;
  const ticks = axisTicks(min, max);

  return (
    <div ref={ref} className="pk-chart-plot">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label}>
          {ticks.map((t, i) => (
            <g key={i}>
              <line
                x1={xOf(t)}
                x2={xOf(t)}
                y1={0}
                y2={height - AXIS_H + 4}
                className="pk-chart-grid"
              />
              <text x={xOf(t)} y={height - 4} textAnchor="middle" className="pk-chart-tick">
                {figure(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const vx = xOf(d.value);
            const y = i * ROW_H;
            return (
              <g key={i}>
                <text
                  x={labelW - 10}
                  y={y + ROW_H / 2}
                  textAnchor="end"
                  dominantBaseline="central"
                  className="pk-chart-label"
                >
                  {d.label.length > 18 ? d.label.slice(0, 17) + "…" : d.label}
                </text>
                <rect
                  x={Math.min(zero, vx)}
                  y={y + (ROW_H - BAR_H) / 2}
                  width={Math.max(1, Math.abs(vx - zero))}
                  height={BAR_H}
                  rx={2}
                  className="pk-chart-bar"
                >
                  <title>{`${d.label}: ${formatCount(d.value)}`}</title>
                </rect>
                <text
                  x={Math.max(zero, vx) + 6}
                  y={y + ROW_H / 2}
                  dominantBaseline="central"
                  className="pk-chart-value"
                >
                  {figure(d.value)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/**
 * Where the axis is marked: steps of 1, 2 or 5 times a power of ten, about four of them across the data, and only
 * within it, so the longest bar still reaches the plot's edge. Never -0.
 */
export function axisTicks(min: number, max: number): number[] {
  const span = max - min;
  if (!(span > 0)) return [0];
  const rough = span / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5].find((m) => m * power >= rough) ?? 10) * power;
  const ticks: number[] = [];
  for (let k = Math.ceil(min / step); k <= Math.floor(max / step); k++) ticks.push(k * step || 0);
  return ticks;
}

/** A value or a tick as a figure: in full (1,190, not 1.2k, which 1,182 would also be), short only from a million. */
export const figure = (n: number) => (Math.abs(n) < 1e6 ? formatCount(n) : formatCompact(n));

/** An element's content width in whole pixels, kept up to date; 0 until it is measured. */
function useWidth(ref: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.floor(el.clientWidth));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** Which column a bar's label or length comes from: Radix's Select (a listbox with type-ahead), in Jali's tokens. */
function ColumnSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: "Label" | "Value";
  value: string;
  options: string[];
  onChange(column: string): void;
}) {
  return (
    <span className="pk-pick">
      <span className="pk-meta" aria-hidden>
        {label}
      </span>
      <Select.Root value={value} onValueChange={onChange}>
        <Select.Trigger className="pk-select" aria-label={`${label} column`}>
          <Select.Value />
          <Select.Icon asChild>
            <CaretDownIcon size={12} weight="bold" aria-hidden />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content className="pk-select-menu" position="popper" sideOffset={4} align="start">
            <Select.Viewport>
              {options.map((c) => (
                <Select.Item key={c} value={c} className="pk-select-item">
                  <Select.ItemText>{c}</Select.ItemText>
                  <Select.ItemIndicator className="pk-select-check">
                    <CheckIcon size={13} weight="bold" aria-hidden />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </span>
  );
}

export const chartKind = definePane("chart", {
  params: chartParams,
  title: "Chart",
  icon: ChartBarIcon,
  width: { min: 360, comfortable: 480 },
  height: { min: 220 },
  inRecent: ({ runId }) => !!runId,
  Component: ChartPane,
});

/** Pick a label column (first text) and a value column (first numeric) for charting a result. */
export function pickChartColumns(
  rows: Row[],
  columns: string[],
): { x: string | null; y: string | null } {
  const sample = rows[0];
  if (!sample) return { x: null, y: null };
  const y =
    columns.find((c) => typeof sample[c] === "number" && !/(^id$|_id$)/.test(c)) ??
    columns.find((c) => typeof sample[c] === "number") ??
    null;
  const x =
    columns.find((c) => c !== y && typeof sample[c] === "string") ??
    columns.find((c) => c !== y) ??
    null;
  return { x, y };
}
