/**
 * A traceroute as the route it took: the figures that matter (hops, the round trip to your router and to the
 * target, silent hops), then the run itself, from you to the target through your network, your ISP and the
 * internet (run.tsx). The run is the hop list: one tab stop; up and down move between hops, N jumps to
 * the next one worth reading, and the chosen hop opens in place.
 */
import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { useCommands } from "jali-layout/react";
import { Route } from "lucide-react";
import { Readout } from "#src/vendor/cyberspec/components/ui/readout.tsx";
import { analysePath, fmtMs } from "#src/scans/path-analysis.ts";
import { bare, listMove } from "#src/ui/lib/keys.ts";
import { defineScanPane, type ScanPaneProps } from "../scan-pane";
import { RouteRun } from "./run";

/** A figure in ms, or a dash where the scan did not measure it (a count of 0 would read as a measurement). */
function Figure({
  label,
  value,
  tone = "signal",
}: {
  label: string;
  value: number | undefined;
  tone?: "signal" | "flag";
}) {
  return value === undefined ? (
    <div className="fig-none" role="group" aria-label={`${label}: not measured`}>
      <span className="scan-note">{label}</span>
      <span className="fig-none-value">—</span>
    </div>
  ) : (
    <Readout label={label} value={value} precision={1} unit="ms" size="sm" tone={tone} />
  );
}

function PathView({ loaded }: ScanPaneProps<"path">) {
  const summary = useMemo(() => analysePath(loaded.scan), [loaded.scan]);
  const target = loaded.scan.target;
  const uid = useId();
  const [cursor, setCursor] = useState(0);
  const rows = summary.rows;
  const at = Math.min(cursor, rows.length - 1);
  const optionId = (n: number) => `${uid}-hop-${n}`;
  const move = (to: number) => setCursor(Math.max(0, Math.min(rows.length - 1, to)));
  const interesting = rows.map((r, i) => (r.notes.length ? i : -1)).filter((i) => i >= 0);

  const nextNote = () => move(interesting.find((i) => i > at) ?? interesting[0] ?? at);

  const onKey = (e: KeyboardEvent) => {
    const to = listMove(e, at, rows.length, { rows: true });
    if (to !== null) move(to);
    else if (e.key === "n" && bare(e)) nextNote();
    else return;
    e.preventDefault();
  };

  useCommands([
    {
      id: "next-note",
      title: "Next hop with a note",
      disabled: interesting.length ? false : "No hop has notes",
      run: nextNote,
    },
    {
      id: "copy",
      title: "Copy hops as text",
      run: () =>
        void navigator.clipboard?.writeText(
          rows
            .map(
              (r) =>
                `${r.hop.n}\t${r.hop.ip ?? "*"}\t${r.rtt !== undefined ? fmtMs(r.rtt) + " ms" : ""}`,
            )
            .join("\n"),
        ),
    },
  ]);

  return (
    <>
      <div className="path-figures">
        <Readout label="Hops" value={summary.hops} size="sm" />
        <Figure label="To your router" value={summary.gatewayRtt} />
        <Figure
          label={summary.reached ? "To the target" : "To the last hop"}
          value={summary.endRtt}
          tone={summary.reached ? "signal" : "flag"}
        />
        <Readout
          label="Silent hops"
          value={summary.silentHops}
          size="sm"
          tone={summary.silentHops && !summary.reached ? "flag" : undefined}
        />
      </div>
      <RouteRun
        runKey={loaded.id}
        summary={summary}
        target={target}
        cursor={at}
        onPick={move}
        onKeyDown={onKey}
        optionId={optionId}
        label="Hops. Up and down arrows move between them; N jumps to the next hop with a note."
      />
    </>
  );
}

export const path = defineScanPane("path", {
  title: "Path",
  icon: Route,
  width: { min: 320, comfortable: 560 },
  Body: PathView,
});
