/**
 * The shared data grid: a virtual window of rows under a sticky header, with sorting, filters, a row menu and an
 * "open beside" action. Focus stays on the grid itself; the selected row is its active descendant.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { copyRaw } from "../../ui/lib/copyRaw";
import { useFocusWhen } from "../../ui/lib/useFocusWhen";
import { useListKeys } from "../../ui/lib/useListKeys";
import { RowMenu } from "./RowMenu";
import { keyHint, type ObjectRef } from "jali-layout";
import type { Row } from "../../data/types";
import { cellKind, columnLabel, formatCell, isNumericType, rawText } from "../format";
import type { SortState } from "./grid-state";
import { NullChip } from "../../ui/atoms/states";

export const ROW_H = 28;
const OVERSCAN_ROWS = 6;
export interface GridColumn {
  name: string;
  type: string;
  format?: "money" | "json" | undefined;
  badge?: "PK" | "FK" | undefined;
}

interface Props {
  columns: GridColumn[];
  total: number;
  rows: Row[];
  /** Absolute index of rows[0]. */
  startOffset: number;
  onRange(start: number, end: number): void;
  /** The cursor's row. A grid whose rows are objects derives it from Jali's selection (TableGrid). */
  selected: number | null;
  /** A grid whose rows have no ref keeps its own cursor (a query's result). */
  onSelect?(i: number): void;
  rowRef?(row: Row): ObjectRef | null;
  link?(value: string | number | null, row: Row, column: GridColumn): ObjectRef | null;
  select?(ref: ObjectRef | null): void;
  peek?(ref: ObjectRef): void;
  openBeside?(ref: ObjectRef): void;
  rowLabel?(ref: ObjectRef): string;
  sort?: SortState | undefined;
  onSort?: ((column: string) => void) | undefined;
  filters?: Record<string, string> | undefined;
  onFilter?: ((column: string, text: string) => void) | undefined;
  onLink?: ((ref: ObjectRef) => void) | undefined;
  focused?: boolean | undefined;
  label: string;
  /** What the grid says under its header when it has no rows (a filter that matched nothing). */
  empty?: React.ReactNode;
}

// A text id ("1957 ALP", "Sputnik 8K71PS") is text: it gets a text column's room, not a number's.
const widthOf = (c: GridColumn) =>
  isNum(c) ? 112 : /(name|email|comment|sql|payload|mission)/.test(c.name) ? 200 : 150;
const ACTION_W = 36;
/**
 * Pane content contract for the grid: text columns share the width the pane has beyond the grid's natural width, up to
 * twice their own, so names, dates and statuses truncate less; ids and numbers keep a tight right-aligned column under
 * their header. Past that the grid holds its measure: header, rows and the open-beside action end at a ruled right
 * edge and the pane continues as plain background. Stretching further would push values apart (a status 600px from
 * its total), and rules running to the pane's edge would read as a missing column.
 */
const GROW = 2;
const grownOf = (c: GridColumn) => (isNum(c) ? widthOf(c) : widthOf(c) * GROW);
const cellStyle = (c: GridColumn): React.CSSProperties => {
  const w = widthOf(c);
  return isNum(c) ? { width: w } : { flex: `${w} 0 ${w}px`, maxWidth: w * GROW };
};
const actionStyle: React.CSSProperties = { width: ACTION_W, flex: "none", marginLeft: "auto" };
const isNum = (c: GridColumn) => isNumericType(c.type) || c.format === "money";

export interface MenuState {
  i: number;
  x: number;
  y: number;
}

/** How long typing rests before a column's filter applies: each key doesn't start a query of its own. */
const FILTER_REST_MS = 250;

/**
 * A column's filter. It applies as the person types, once they pause, and at once on Enter or on leaving the field.
 * It shows what the grid filters by, so the grid's Clear empties it too.
 */
function FilterInput({
  column,
  value,
  onFilter,
}: {
  column: string;
  value: string;
  onFilter(column: string, text: string): void;
}) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setText(value), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const apply = (next: string) => {
    clearTimeout(timer.current);
    if (next !== value) onFilter(column, next);
  };
  return (
    <input
      aria-label={`Filter ${column}`}
      placeholder="Filter"
      value={text}
      onChange={(e) => {
        const next = e.currentTarget.value;
        setText(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => onFilter(column, next), FILTER_REST_MS);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          apply(e.currentTarget.value);
        }
      }}
      onBlur={(e) => apply(e.currentTarget.value)}
    />
  );
}

export function Grid(p: Props) {
  // The grid is the element that scrolls: it takes focus, so the keys that move through it reach what scrolls it.
  const bodyRef = useFocusWhen<HTMLDivElement>(!!p.focused);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(0);
  const headerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    setHeight(el.clientHeight);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
    // The body's ref is the same object every render.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);

  const first = Math.max(0, Math.floor(scrollTop / ROW_H) - OVERSCAN_ROWS);
  const last = Math.min(p.total, Math.ceil((scrollTop + height) / ROW_H) + OVERSCAN_ROWS);
  const { onRange } = p;
  useEffect(() => {
    onRange(first, last);
  }, [first, last, onRange]);

  // Keep the selection in view.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || p.selected === null) return;
    const top = p.selected * ROW_H,
      headerH = headerRef.current?.offsetHeight ?? 0;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW_H + headerH > el.scrollTop + el.clientHeight)
      el.scrollTop = top + ROW_H + headerH - el.clientHeight;
    // The body's ref is the same object every render.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [p.selected]);

  const [menu, setMenu] = useState<MenuState | null>(null);
  // Focus stays on the grid; the selected row is its active descendant, so a screen reader reads each row J, K or an
  // arrow moves to. Row ids are this grid's own: two grids of the same table can be on screen.
  const rowIdBase = useId();
  const rowId = (i: number) => `${rowIdBase}-r${i}`;

  const refAt = (i: number) => {
    const row = p.rows[i - p.startOffset];
    return row ? (p.rowRef?.(row) ?? null) : null;
  };
  const selectAt = (i: number) => {
    p.onSelect?.(i);
    const ref = refAt(i);
    // A row past the loaded rows has no ref yet: a grid that keeps the index (onSelect) selects it once it loads,
    // rather than clearing the selection now.
    if (!ref && p.onSelect && (i < p.startOffset || i >= p.startOffset + p.rows.length)) return;
    p.select?.(ref);
  };
  // Opening a row selects it first, so the detail it opens follows the list (or the list's detail shows it).
  const openAt = (i: number) => {
    const ref = refAt(i);
    if (!ref) return;
    if (i !== cur) selectAt(i);
    p.openBeside?.(ref);
  };
  const peekAt = (i: number) => {
    const ref = refAt(i);
    if (ref) p.peek?.(ref);
  };
  const width = p.columns.reduce((s, c) => s + widthOf(c), 0) + (p.openBeside ? ACTION_W : 0);
  const measure = p.columns.reduce((s, c) => s + grownOf(c), 0) + (p.openBeside ? ACTION_W : 0) + 1;
  const move = (to: number) => {
    if (p.total) selectAt(Math.max(0, Math.min(p.total - 1, to)));
  };
  const cur = p.selected ?? -1;

  const listKeys = useListKeys(p.total, cur, move);

  const page = Math.max(1, Math.floor(height / ROW_H) - 2);
  const openMenu = () => {
    const at = document.getElementById(rowId(cur)) ?? bodyRef.current;
    if (!at) return false;
    const r = at.getBoundingClientRect();
    setMenu({ i: cur, x: r.left + 24, y: r.bottom - 4 });
  };
  // Past J/K (useListKeys): each key, when it applies, and what it does. One that returns false did nothing.
  const keys: { is(e: React.KeyboardEvent): boolean; run(): void | false }[] = [
    { is: (e) => e.key === "Home", run: () => move(0) },
    { is: (e) => e.key === "End", run: () => move(p.total - 1) },
    { is: (e) => e.key === "PageDown", run: () => move(cur + page) },
    { is: (e) => e.key === "PageUp", run: () => move(cur - page) },
    {
      is: (e) => e.key === " " && !e.metaKey && !e.ctrlKey && !e.altKey && cur >= 0 && !!p.peek,
      run: () => peekAt(cur),
    },
    {
      is: (e) => (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) && cur >= 0,
      run: openMenu,
    },
    {
      is: (e) => e.key === "Enter" && e.altKey && cur >= 0 && !!p.openBeside,
      run: () => openAt(cur),
    },
  ];
  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "INPUT" || listKeys(e)) return;
    const key = keys.find((k) => k.is(e));
    if (key && key.run() !== false) e.preventDefault();
  };

  return (
    <div className="pk-grid">
      <div
        className="pk-gbody"
        ref={bodyRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        tabIndex={0}
        role="grid"
        aria-label={p.label}
        // The list's keys, said to assistive tech rather than printed over every grid.
        aria-keyshortcuts={["J", "K", p.peek && "Space", p.openBeside && "Alt+Enter"]
          .filter(Boolean)
          .join(" ")}
        // The header row is row 1, so the data rows are 2 to total + 1.
        aria-rowcount={p.total + 1}
        aria-activedescendant={
          cur >= first && cur < last && p.rows[cur - p.startOffset] ? rowId(cur) : undefined
        }
        onKeyDown={onKeyDown}
        onCopy={copyRaw}
      >
        <div
          className="pk-gh"
          ref={headerRef}
          role="row"
          aria-rowindex={1}
          style={{ position: "sticky", top: 0, zIndex: 2, minWidth: width, maxWidth: measure }}
        >
          {p.columns.map((c) => {
            const num = isNum(c);
            const sorted = p.sort?.column === c.name ? p.sort.dir : null;
            return (
              <div
                key={c.name}
                role="columnheader"
                aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : "none"}
                className={`pk-hcell${num ? " r" : ""}`}
                style={cellStyle(c)}
              >
                <button
                  className="sort"
                  disabled={!p.onSort}
                  onClick={() => p.onSort?.(c.name)}
                  title={`${c.name} (${c.type})`}
                >
                  <span>{columnLabel(c.name, c.format)}</span>
                  {c.badge && <span className="pk-chip key">{c.badge}</span>}
                  {sorted && <span aria-hidden>{sorted === "asc" ? "↑" : "↓"}</span>}
                </button>
                <span className="type">
                  {c.format === "money" ? "money" : c.type.toLowerCase()}
                </span>
                {p.onFilter && (
                  <FilterInput
                    column={c.name}
                    value={p.filters?.[c.name] ?? ""}
                    onFilter={p.onFilter}
                  />
                )}
              </div>
            );
          })}
          {p.openBeside && (
            <div role="columnheader" style={actionStyle}>
              <span className="sr-only">Open beside</span>
            </div>
          )}
        </div>
        <div
          className="pk-grows"
          style={{ height: p.total * ROW_H, minWidth: width, maxWidth: measure }}
        >
          {p.rows.map((row, k) => {
            const i = p.startOffset + k;
            if (i < first || i >= last) return null;
            return (
              <div
                key={i}
                id={rowId(i)}
                role="row"
                aria-rowindex={i + 2}
                aria-selected={i === p.selected}
                className="pk-row"
                style={{ top: i * ROW_H, right: 0 }}
                onClick={() => selectAt(i)}
                onDoubleClick={() => openAt(i)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  selectAt(i);
                  setMenu({ i, x: e.clientX, y: e.clientY });
                }}
              >
                {p.columns.map((c) => {
                  const v = row[c.name] ?? null;
                  const kind = cellKind(v, c);
                  const link = p.link?.(v, row, c) ?? null;
                  const raw = rawText(v);
                  return (
                    <div
                      key={c.name}
                      role="gridcell"
                      className={`pk-cell${isNum(c) ? " r num" : ""}${kind === "json" ? " json" : ""}${kind === "time" ? " time" : ""}`}
                      style={cellStyle(c)}
                      title={raw}
                      data-raw={v === null ? undefined : raw}
                    >
                      {v === null ? (
                        <NullChip />
                      ) : link ? (
                        <button
                          className={`pk-link${typeof v === "number" ? " num" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            p.onLink?.(link);
                          }}
                        >
                          {formatCell(v, c)}
                        </button>
                      ) : (
                        formatCell(v, c)
                      )}
                    </div>
                  );
                })}
                {p.openBeside && (
                  <div role="gridcell" className="pk-cell pk-act" style={actionStyle}>
                    <button
                      className="pk-open"
                      tabIndex={i === p.selected ? 0 : -1}
                      aria-label={(refAt(i) && p.rowLabel?.(refAt(i)!)) ?? "Open beside"}
                      title={`Open beside (${keyHint("Alt+Enter")})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openAt(i);
                      }}
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                        <path
                          d="M3 9 9 3M4.5 3H9v4.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {p.total === 0 && p.empty}
      </div>
      {menu && (
        <RowMenu
          menu={menu}
          onClose={() => {
            setMenu(null);
            bodyRef.current?.focus({ preventScroll: true });
          }}
          onOpen={p.openBeside && (() => openAt(menu.i))}
          onPeek={p.peek && (() => peekAt(menu.i))}
          id={String(refAt(menu.i)?.params.id ?? "") || null}
        />
      )}
    </div>
  );
}
