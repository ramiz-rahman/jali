import { useEffect, useState } from "react";
import { useDataLayer } from "../data/react";
import { Activity, useJaliModel, useJaliState, Shelf } from "jali-layout/react";
import { BuiltWithJali, Maker } from "../maker/maker";
import { useShowStats } from "./stats-pref";
import { useShellMode } from "./mode";

export function StatusLine() {
  const tucked = useJaliState((s) => s.layout.overlay?.tucks?.length ?? 0);
  // Fetch and cache telemetry is for a layout (Data Studio); a curated page speaks in views (mode.ts).
  const mode = useShellMode();
  const showStats = useShowStats() && mode.stats;
  return (
    <footer className="status" aria-label="Status" data-shelf-on={tucked ? "" : undefined}>
      <BuiltWithJali />
      {/* Hidden panes live here, on the left, so the workspace height never changes. The count and focus step right. */}
      <Shelf />
      <PaneCount />
      <BusyTucked />
      <ModeHint />
      {showStats ? <Stats /> : null}
      <Maker />
    </footer>
  );
}

/** How many panes (or views) there are, which hidden, tucked or folded, and which has focus. */
function PaneCount() {
  const m = useJaliModel();
  const mode = useShellMode();
  const focused = useJaliState((s) => s.view.focused);
  // Every tucked pane, shown or not (the shelf lists them all); folded panes are counted separately.
  const tucked = useJaliState((s) => s.layout.overlay?.tucks?.length ?? 0);
  // Panes a curated page hides: no slot and no tab.
  const off = useJaliState((s) => s.layout.overlay?.hidden?.length ?? 0);
  const folded = m.panes.filter((p) => p.where === "folded").length;
  const n = m.panes.length - off;
  const [one, many] = mode.noun;
  const parts = [
    `${n} ${n === 1 ? one : many}${mode.onScreen ? " on screen" : ""}`,
    mode.hidden && off ? `${off} hidden` : "",
    tucked ? `${tucked} tucked` : "",
    folded ? `${folded} folded` : "",
    `Focus: ${focused ? (m.pane(focused)?.title ?? "pane") : "none"}`,
  ];
  return (
    <span className="status-main" data-testid="status-main">
      {parts.filter(Boolean).join(" · ")}
    </span>
  );
}

/** A tucked pane that is working, needs the person or failed, with Jali's own mark for it, as its tab has. */
function BusyTucked() {
  const m = useJaliModel();
  const activity = useJaliState((s) => s.activity);
  const tucks = useJaliState((s) => s.layout.overlay?.tucks);
  const busy = Object.entries(activity).filter(
    ([id, a]) =>
      (a === "needs-you" || a === "working" || a === "error") && tucks?.some((t) => t.pane === id),
  );
  if (!busy.length) return null;
  return (
    <span className="status-busy">
      {busy.map(([id, a]) => (
        <span key={id} className="status-busy-pane">
          <Activity activity={a} />
          {m.pane(id)?.title ?? "pane"}
        </span>
      ))}
    </span>
  );
}

/** Only a mode says its keys: how to leave it. Otherwise the keys live in ⌘K (the top bar's button) and the settings. */
function ModeHint() {
  const view = useJaliState((s) => s.view);
  const resizeMode = useJaliState((s) => s.resizeMode);
  const hint = resizeMode
    ? "Resize mode · arrows, ⇧ for 64px · Esc to leave"
    : view.zoomed
      ? "Zoomed · Esc to restore"
      : view.peek
        ? "Peek · Esc to close"
        : null;
  return hint ? <span className="status-hint">{hint}</span> : null;
}

function Stats() {
  const data = useDataLayer();
  const [s, setS] = useState(data.stats());
  useEffect(() => {
    const t = setInterval(() => setS(data.stats()), 500);
    return () => clearInterval(t);
  }, [data]);
  return (
    <span className="status-stats" data-testid="fetch-stats">
      fetches <b>{s.fetches}</b> · cache hits <b>{s.cacheHits}</b>
    </span>
  );
}
