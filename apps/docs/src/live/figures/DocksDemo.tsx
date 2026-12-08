/**
 * Interactive Docks demo for `/learn/docks`: two tiled work panes beside three declared docks (Assistant, Inspector,
 * Console), with toggle controls, width presets, preset switching, and Reset layout so readers can try shared-edge
 * tabs, corners, floating, resizing, layout independence, and the "work wins" fit order live.
 */
import { useState, useSyncExternalStore } from "react";
import {
  ListBulletsIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  TerminalWindowIcon,
  TicketIcon,
} from "@phosphor-icons/react";
import { createJali, row, type DockState, type Jali } from "jali-layout";
import { chooser } from "jali-layout/chooser";
import { dock, docks } from "jali-layout/docks";
import { palette } from "jali-layout/palette";
import { popOut } from "jali-layout/pop-out";
import { PaneHeaderActions, definePane, usePaneState } from "jali-layout/react";
import { embedded, useEmbeddedId } from "../workspace/embedded";
import { LiveWorkspace } from "../workspace/LiveWorkspace";

function DockPill({ label = "Dock" }: { label?: string }) {
  return (
    <PaneHeaderActions>
      <span className="live-dock-tag">{label}</span>
    </PaneHeaderActions>
  );
}

const ticketsPane = definePane("tickets", {
  params: {},
  title: () => "Tickets",
  icon: ListBulletsIcon,
  width: { min: 250, comfortable: 320 },
  height: { min: 160, comfortable: 240 },
  Component: () => (
    <div className="live-dock-body">
      <p className="live-dock-kicker">Layout pane</p>
      <ul className="live-dock-list">
        <li>#101 · Export CSV truncates UTF-8</li>
        <li>#102 · Keyboard focus after closing dialog</li>
        <li>#103 · Webhook retries stall on 429</li>
      </ul>
    </div>
  ),
});

const ticketPane = definePane("ticket", {
  params: { id: Number },
  title: ({ id }) => `Ticket #${id}`,
  icon: TicketIcon,
  width: { min: 250, comfortable: 320 },
  height: { min: 160, comfortable: 240 },
  Component: () => (
    <div className="live-dock-body">
      <p className="live-dock-kicker">Layout pane</p>
      <p className="live-dock-copy">
        Drag this pane onto Tickets, switch presets, or click Reset layout: the tiled panes
        rearrange while the tinted docks stay put.
      </p>
    </div>
  ),
});

const assistantPane = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  icon: SparkleIcon,
  width: { min: 200, comfortable: 250 },
  height: { min: 130, comfortable: 180 },
  Component: () => {
    const [note, setNote] = usePaneState(
      "note",
      "Try moving me between edges, or click Reset layout.",
    );
    return (
      <div className="live-dock-body">
        <DockPill />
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
  icon: SlidersHorizontalIcon,
  width: { min: 200, comfortable: 250 },
  height: { min: 130, comfortable: 180 },
  Component: () => (
    <div className="live-dock-body">
      <DockPill />
      <p className="live-dock-copy">
        Open beside Assistant on the right edge to see shared-edge tabs. Move either dock to left,
        bottom or float from its header menu.
      </p>
    </div>
  ),
});

const consolePane = definePane("console", {
  params: {},
  title: () => "Console",
  icon: TerminalWindowIcon,
  width: { min: 200, comfortable: 260 },
  height: { min: 100, comfortable: 130 },
  Component: () => (
    <div className="live-dock-body live-dock-mono">
      <DockPill />
      <div>[12:04:01] dock ready · side docks own corners</div>
      <div>[12:04:03] switch presets or reset layout: docks stay put</div>
    </div>
  ),
});

const WIDTHS = [
  { label: "Wide", px: 0 },
  { label: "Tight (720px)", px: 720 },
  { label: "Float (610px)", px: 610 },
  { label: "Phone (420px)", px: 420 },
] as const;

function useDemoSnapshot(jali: Jali): {
  docks: readonly DockState[];
  presetId: string | undefined;
} {
  const [snap, setSnap] = useState(() => ({
    docks: jali.docks.list(),
    presetId: jali.get().presetId,
  }));
  return useSyncExternalStore(
    (cb) =>
      jali.subscribe(() => {
        setSnap({ docks: jali.docks.list(), presetId: jali.get().presetId });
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
      panes: [ticketsPane, ticketPane, assistantPane, inspectorPane, consolePane],
      presets: [
        {
          id: "triage",
          label: "Triage",
          layout: row(ticketsPane({}), ticketPane({ id: 101 })),
        },
        {
          id: "single",
          label: "Single ticket",
          layout: ticketPane({ id: 101 }),
        },
      ],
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
      label: "Interactive Docks demo",
    }),
  );
  const { docks: list, presetId } = useDemoSnapshot(jali);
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
        <div className="live-docks-group" role="group" aria-label="Frame width and layout">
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
            onClick={() => jali.actions.preset(presetId === "triage" ? "single" : "triage")}
          >
            {presetId === "triage" ? "Single preset" : "Triage preset"}
          </button>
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
