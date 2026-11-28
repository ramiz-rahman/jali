/**
 * The subnet as a map: all 256 addresses of the /24 in address order, a row at a time, each row labelled with its
 * first address, the way a hex dump labels each row with its offset. An address the table holds is a tile in its
 * kind's style; the rest are dark points. Where a tile sits is its address, so the map needs no key to read it, and
 * how empty it is says what an ARP table is: the few machines this one has talked to lately, not a census.
 *
 * Entries outside the subnet (multicast groups, another network, IPv6) sit in a lane under it.
 *
 * Pointing at an address scans it: a crosshair runs through its row and column, a reticle frames it and the rest of
 * the map steps back. A click locks it. Over the map, the legend counts each kind, and picking a kind isolates it.
 * A new table sweeps in, address by address, the way a ping sweep finds them.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import {
  KIND_PLURAL,
  KINDS,
  groupName,
  type Entry,
  type EntryKind,
  type SubnetMap,
} from "./map-model";

/** What is targeted: an entry, or an address with none. */
export type Target = { entry: Entry; octet?: number } | { entry?: undefined; octet: number };

export type Filter = "all" | EntryKind;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function SubnetMapView({
  map,
  cols,
  cell,
  target,
  locked,
  filter,
  counts,
  bootKey,
  onFilter,
  onPoint,
  onLeave,
  onPick,
  onKeyDown,
  label,
  describedBy,
}: {
  map: SubnetMap;
  cols: number;
  /** A tile's side, in px. */
  cell: number;
  target?: Target;
  /** The target is held, not just pointed at. */
  locked: boolean;
  filter: Filter;
  counts: Record<EntryKind, number>;
  bootKey: string;
  onFilter: (f: Filter) => void;
  onPoint: (t: Target) => void;
  onLeave: () => void;
  onPick: (t: Target) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  label: string;
  describedBy: string;
}) {
  const well = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | undefined>(undefined);
  const [grid, setGrid] = useState<Box | undefined>(undefined);
  const onMap = target?.octet !== undefined;
  const sel =
    target?.octet !== undefined
      ? `[data-o="${target.octet}"]`
      : target?.entry
        ? `[data-id="${CSS.escape(target.entry.row.id)}"]`
        : "";

  // The reticle and crosshair follow the target's tile, measured, so they land on it at any size.
  useLayoutEffect(() => {
    const el = well.current;
    if (!el || !sel) {
      setBox(undefined);
      return;
    }
    const measure = () => {
      const t = el.querySelector<HTMLElement>(sel);
      const g = el.querySelector<HTMLElement>(".dv-grid");
      const base = el.getBoundingClientRect();
      const rel = (r: DOMRect): Box => ({
        x: r.left - base.left,
        y: r.top - base.top,
        w: r.width,
        h: r.height,
      });
      setBox(t ? rel(t.getBoundingClientRect()) : undefined);
      setGrid(g ? rel(g.getBoundingClientRect()) : undefined);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sel, cols, cell, bootKey]);

  const toTarget = (e: { target: EventTarget }): Target | undefined => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-o], [data-id]");
    if (!t) return undefined;
    if (t.dataset.o !== undefined) {
      const o = Number(t.dataset.o);
      const entry = map.cells[o];
      return entry ? { entry, octet: o } : { octet: o };
    }
    const entry = map.outside.find((x) => x.row.id === t.dataset.id);
    return entry ? { entry } : undefined;
  };

  const shown = (k: EntryKind) => filter === "all" || filter === k;
  const rows = Array.from({ length: Math.ceil(256 / cols) }, (_, r) => r * cols);
  const targetRow = target?.octet !== undefined ? Math.floor(target.octet / cols) : -1;
  const label3 = cell >= 22;

  return (
    <section className="dv-map" aria-label="Subnet map">
      <header className="dv-map-head">
        <p className="dv-subnet">
          <b className="mono">{map.prefix ? `${map.prefix}.0/24` : "No IPv4 subnet"}</b>
          {map.prefix ? <span>256 addresses</span> : null}
        </p>
        <div className="dv-legend" role="group" aria-label="Isolate a kind of entry">
          {KINDS.filter((k) => counts[k] > 0).map((k) => (
            <button
              key={k}
              type="button"
              className="dv-key"
              data-kind={k}
              aria-pressed={filter === k}
              title={filter === k ? "Show every kind" : `Show only: ${KIND_PLURAL[k]}`}
              onClick={() => onFilter(filter === k ? "all" : k)}
            >
              <i className="dv-swatch" data-kind={k} aria-hidden />
              {KIND_PLURAL[k]}
              <span className="dv-key-n">{counts[k]}</span>
            </button>
          ))}
        </div>
      </header>

      <div
        className="dv-scope"
        role="group"
        tabIndex={0}
        aria-label={label}
        aria-describedby={describedBy}
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End Escape"
        data-dim={target ? "" : undefined}
        data-filter={filter === "all" ? undefined : filter}
        onKeyDown={onKeyDown}
        style={{ "--dv-cell": `${cell}px`, "--dv-cols": cols } as CSSProperties}
      >
        <div
          key={bootKey}
          ref={well}
          className="dv-well"
          data-boot=""
          onPointerOver={(e) => {
            const t = toTarget(e);
            if (t) onPoint(t);
          }}
          onPointerLeave={onLeave}
          onClick={(e) => {
            const t = toTarget(e);
            if (t) onPick(t);
          }}
        >
          {map.prefix ? (
            <div className="dv-grid">
              {rows.map((start, r) => (
                <div key={start} className="dv-row" data-on={r === targetRow ? "" : undefined}>
                  <span className="dv-row-at" aria-hidden>
                    .{start}
                  </span>
                  {Array.from({ length: cols }, (_, c) => {
                    const o = start + c;
                    const e = map.cells[o];
                    return (
                      <span
                        key={o}
                        className="dv-c"
                        data-o={o}
                        data-kind={e?.kind}
                        data-off={e && !shown(e.kind) ? "" : undefined}
                        data-on={target?.octet === o ? "" : undefined}
                        style={{ "--i": o } as CSSProperties}
                        aria-hidden
                      >
                        {e && label3 ? o : null}
                      </span>
                    );
                  })}
                </div>
              ))}
              <i className="dv-sweep" aria-hidden />
            </div>
          ) : null}

          {map.outside.length ? (
            <div className="dv-lane">
              <span className="dv-lane-label">{map.prefix ? "Outside the subnet" : "Entries"}</span>
              <div className="dv-lane-tiles">
                {map.outside.map((e) => (
                  <span
                    key={e.row.id}
                    className="dv-t"
                    data-id={e.row.id}
                    data-kind={e.kind}
                    data-off={!shown(e.kind) ? "" : undefined}
                    data-on={target?.entry === e ? "" : undefined}
                    aria-hidden
                  >
                    <b>{e.row.ip || e.row.mac || "?"}</b>
                    {groupName(e.row.ip) ? <span>{groupName(e.row.ip)}</span> : null}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {box && grid && onMap ? (
            <>
              <i
                className="dv-hair"
                data-axis="col"
                aria-hidden
                style={{
                  transform: `translate(${box.x}px, ${grid.y}px)`,
                  width: box.w,
                  height: grid.h,
                }}
              />
              <i
                className="dv-hair"
                data-axis="row"
                aria-hidden
                style={{
                  transform: `translate(${grid.x}px, ${box.y}px)`,
                  width: grid.w,
                  height: box.h,
                }}
              />
            </>
          ) : null}
          {box ? (
            <i
              className="dv-ret"
              data-kind={target?.entry?.kind ?? "empty"}
              data-locked={locked ? "" : undefined}
              aria-hidden
              style={{
                transform: `translate(${box.x}px, ${box.y}px)`,
                width: box.w,
                height: box.h,
              }}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}
