import type { KeyboardEvent } from "react";
import type { layout } from "@jali/core/adapter";

export function tabIndex(key: string, i: number, count: number, rtl: boolean) {
  const right = rtl ? -1 : 1;
  const targets = new Map([
    ["Home", 0],
    ["End", count - 1],
    ["ArrowRight", (i + right + count) % count],
    ["ArrowLeft", (i - right + count) % count],
  ]);
  return targets.get(key) ?? -1;
}

function arrows(axis: layout.Axis, step: number, rtl: boolean) {
  const horizontal = rtl ? -step : step;
  return axis === "row"
    ? new Map([
        ["ArrowRight", horizontal],
        ["ArrowLeft", -horizontal],
      ])
    : new Map([
        ["ArrowDown", step],
        ["ArrowUp", -step],
      ]);
}

export function movement(e: KeyboardEvent, d: layout.DividerBox, rtl: boolean) {
  if (e.key === "Home") return d.min - d.value;
  if (e.key === "End") return d.max - d.value;
  const step = e.shiftKey ? 48 : 12;
  return arrows(d.axis, step, rtl).get(e.key);
}

function cycle(e: KeyboardEvent, panes: layout.PaneBox[], prefix: string) {
  const doc = e.currentTarget.ownerDocument;
  const visible = panes.filter((p) => !p.hidden);
  const panel = (id: string) => doc.getElementById(prefix + "-panel-" + encodeURIComponent(id));
  const index = visible.findIndex(
    (p) =>
      panel(p.id)?.contains(e.target as Node) ||
      prefix + "-tab-" + encodeURIComponent(p.id) === (e.target as HTMLElement).id,
  );
  const start = index < 0 && e.shiftKey ? 0 : index;
  const next = (start + (e.shiftKey ? -1 : 1) + visible.length) % visible.length;
  panel(visible[next]!.id)?.focus();
}

export function cycleFocus(e: KeyboardEvent, panes: layout.PaneBox[], prefix: string) {
  if (e.key !== "F6" || e.defaultPrevented) return;
  if ([e.altKey, e.ctrlKey, e.metaKey].some(Boolean)) return;
  e.preventDefault();
  cycle(e, panes, prefix);
}
