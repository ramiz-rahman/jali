/**
 * Interactive Docks demo for `/learn/docks`: two tiled work panes beside three declared docks (Assistant, Inspector,
 * Console), with toggle controls and width presets so readers can try shared-edge tabs, corners, floating, resizing,
 * layout independence, and the "work wins" fit order live.
 */
import { useState, useSyncExternalStore } from "react";
import { createJali, row, type DockState, type Jali } from "jali-layout";
import { chooser } from "jali-layout/chooser";
import { dock, docks } from "jali-layout/docks";
import { palette } from "jali-layout/palette";
import { popOut } from "jali-layout/pop-out";
import { definePane, usePaneState } from "jali-layout/react";
import { embedded, useEmbeddedId } from "../workspace/embedded";
import { LiveWorkspace } from "../workspace/LiveWorkspace";

const workPane = definePane("work", {
  params: { id: Number },
  title: ({ id }) => (id === 1 ? "Tickets" : `Ticket #${id}`),
  width: { min: 250, comfortable: 320 },
  height: { min: 160, comfortable: 240 },
  Component: ({ params }) => (
    <div className="live-dock-body">
      {params.id === 1 ? (
        <ul className="live-dock-list">
          <li>#101 · Export CSV truncates UTF-8</li>
          <li>#102 · Keyboard focus after closing dialog</li>
          <li>#103 · Webhook retries stall on 429</li>
        </ul>
      ) : (
        <p className="live-dock-copy">
          Work pane in the layout tree. Narrow the frame below 720px: the dock shrinks first, then
          floats so both work panes stay side by side.
        </p>
      )}
    </div>
  ),
});

const assistantPane = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  width: { min: 200, comfortable: 250 },
  height: { min: 130, comfortable: 180 },
  Component: () => {
    const [note, setNote] = usePaneState(
      "note",
      "Try moving me between edges, or narrow the frame.",
    );
    return (
      <div className="live-dock-body">
        <label className="live-dock-label" htmlFor="live-dock-note">
          Draft (kept via usePaneState)
        </label>
        <textarea
          id="live-dock-note"
          className="live-dock-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    );
  },
});

const inspectorPane = definePane("inspector", {
  params: {},
  title: () => "Inspector",
  width: { min: 200, comfortable: 250 },
  height: { min: 130, comfortable: 180 },
  Component: () => (
    <div className="live-dock-body">
      <p className="live-dock-copy">
        Open beside Assistant on the right edge to see shared-edge tabs. Move either dock to left,
        bottom, or float from its header menu.
      </p>
    </div>
  ),
});

const consolePane = definePane("console", {
  params: {},
  title: () => "Console",
  width: { min: 200, comfortable: 260 },
  height: { min: 100, comfortable: 130 },
  Component: () => (
    <div className="live-dock-body live-dock-mono">
      <div>[12:04:01] dock ready · side docks own corners</div>
      <div>[12:04:03] try Reset layout — docks stay put</div>
    </div>
  ),
});

const WIDTHS = [
  { label: "Wide", px: 0 },
  { label: "Tight (720px)", px: 720 },
  { label: "Float (610px)", px: 610 },
  { label: "Phone (420px)", px: 420 },
] as const;

function useDockSnapshots(jali: Jali): readonly DockState[] {
  const [snap, setSnap] = useState<readonly DockState[]>(() => jali.docks.list());
  return useSyncExternalStore(
    (cb) =>
      jali.subscribe(() => {
        setSnap(jali.docks.list());
        cb();
      }),
    () => snap,
    () => snap,
  );
}

export interface DocksDemoProps {
  height?: number;
  caption?: string;
}

export function DocksDemoPart({ height = 400, caption }: DocksDemoProps) {
  const id = useEmbeddedId("docks-demo");
  const [jali] = useState(() =>
    createJali({
      ...embedded(id),
      panes: [workPane, assistantPane, inspectorPane, consolePane],
      layout: row(workPane({ id: 1 }), workPane({ id: 101 })),
      features: [
        docks([
          dock("assistant", assistantPane({}), {
            at: "right",
            open: true,
            places: ["left", "right", "bottom", "float", "out"],
            size: { min: 200, default: 250, max: 0.45 },
          }),
          dock("inspector", inspectorPane({}), {
            at: "right",
            places: ["left", "right", "bottom", "float"],
            size: { min: 200, default: 250 },
          }),
          dock("console", consolePane({}), {
            at: "bottom",
            places: ["bottom", "top", "float"],
            size: { min: 100, default: 130, max: 220 },
          }),
        ]),
        palette(),
        chooser(),
        popOut(),
      ],
      name: "Docks demo",
      label: "Interactive Docks workspace",
    }),
  );
  const list = useDockSnapshots(jali);
  const [widthPx, setWidthPx] = useState(0);

  return (
    <figure className="live-figure" data-live="docks">
      <div className="live-docks-bar">
        <div className="live-docks-group" role="group" aria-label="Toggle docks">
          {list.map((d) => (
            <button
              key={d.id}
              type="button"
              className="live-frame-play"
              aria-pressed={d.open}
              data-active={d.open || undefined}
              onClick={() => jali.docks.toggle(d.id)}
            >
              {d.id[0]!.toUpperCase() + d.id.slice(1)}
              {d.open ? <span className="live-docks-badge">{d.place}</span> : null}
            </button>
          ))}
        </div>
        <div className="live-docks-group" role="group" aria-label="Frame width">
          {WIDTHS.map((w) => (
            <button
              key={w.label}
              type="button"
              className="live-frame-play"
              aria-pressed={widthPx === w.px}
              data-active={widthPx === w.px || undefined}
              onClick={() => setWidthPx(w.px)}
            >
              {w.label}
            </button>
          ))}
          <button
            type="button"
            className="live-frame-play"
            onClick={() => jali.actions.resetLayout()}
          >
            Reset layout
          </button>
        </div>
      </div>
      <div className="live-docks-stage" style={widthPx ? { maxWidth: widthPx } : undefined}>
        <LiveWorkspace jali={jali} height={height} />
      </div>
      {caption ? <figcaption className="live-caption">{caption}</figcaption> : null}
    </figure>
  );
}
