/**
 * Around the world: the M-Lab comparison (live/mlab.ts). Places to pick, a consent dialog before anything is sent
 * (M-Lab publishes every test with the IP address it came from), then one row per place: where the server was, its
 * round trip, and the rates each way.
 */
import { useState } from "react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Checkbox, CheckboxGroup } from "#src/vendor/cyberspec/components/ui/checkbox.tsx";
import { DataTable } from "#src/vendor/cyberspec/components/ui/data-table.tsx";
import { Dialog } from "#src/vendor/cyberspec/components/ui/dialog.tsx";
import { Panel } from "#src/vendor/cyberspec/components/ui/panel.tsx";
import {
  cancelMlab,
  mlabStore,
  runMlab,
  type MlabSession,
  type PlaceResult,
} from "#src/live/mlab.ts";
import { DEFAULT_PLACES, MLAB, mostBytes, PLACES } from "#src/live/mlab-model.ts";
import type { Direction } from "#src/live/http.ts";
import { linkStore } from "#src/live/link.ts";
import { Causes } from "#src/ui/molecules/states.tsx";
import { useStore } from "#src/ui/lib/use-store.ts";

/** Decimal megabytes, or gigabytes from a thousand of them. */
const size = (bytes: number) =>
  bytes >= 1e9 ? `${+(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`;

const mbpsText = (rate: number | undefined) =>
  rate === undefined ? "–" : rate >= 100 ? rate.toFixed(0) : rate.toFixed(1);

/** A rate cell: the result, or the latest half-second while it runs, or why there is none. */
function rateCell(row: PlaceResult, direction: Direction, session: MlabSession) {
  const live = session.current?.place === row.place.id && session.current.direction === direction;
  const t = row[direction];
  if (live) return t?.windows.length ? `${mbpsText(t.windows.at(-1))}…` : "Measuring…";
  if (t) return mbpsText(t.rate);
  return row.error ? "–" : "";
}

export function WorldPanel() {
  const session = useStore(mlabStore);
  // The measurement above holds the link (live/link.ts): this waits for it.
  const busy = useStore(linkStore) === "connection";
  const [places, setPlaces] = useState<string[]>(DEFAULT_PLACES);
  const [asking, setAsking] = useState(false);
  const running = session.status === "running";
  const failed = session.results.flatMap((r) =>
    r.error ? [{ what: r.place.label, why: r.error }] : [],
  );
  const chosen = PLACES.filter((p) => places.includes(p.id));
  return (
    <Panel title="Around the world" className="hs-world">
      <p className="hs-note">
        The same kind of test against Measurement Lab’s servers in other places. Further away means
        a longer round trip, and one connection gets less through. Optional, and asked before it
        runs: M-Lab publishes every test.
      </p>
      <CheckboxGroup
        label="Places"
        value={places}
        onValueChange={(value) => setPlaces([...value])}
        disabled={running}
      >
        {PLACES.map((p) => (
          <Checkbox key={p.id} value={p.id} label={p.label} />
        ))}
      </CheckboxGroup>
      <div className="hs-actions">
        <Button
          tone="primary"
          disabled={running || busy || !places.length}
          onClick={() => setAsking(true)}
        >
          {session.status === "idle" ? "Test these places" : "Test again"}
        </Button>
        {running ? <Button onClick={cancelMlab}>Cancel</Button> : null}
      </div>
      {busy ? (
        <p className="hs-note">
          Waits for the measurement above to finish, so they don’t share the link.
        </p>
      ) : null}
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title="Publish this test with M-Lab?"
        description="Measurement Lab is a research consortium that publishes every test it runs as open data."
        confirm="Run and publish"
        cancel="Not now"
        onConfirm={() => void runMlab(places)}
        code=""
      >
        <p>
          Your results will be public, with your IP address and the time of each test. That is
          M-Lab’s policy, not this app’s:{" "}
          <a className="hs-world-link" href={MLAB.privacy} target="_blank" rel="noreferrer">
            M-Lab’s privacy policy
          </a>
          .
        </p>
        <p>
          It tests {chosen.length} {chosen.length === 1 ? "place" : "places"} (
          {chosen.map((p) => p.label).join(", ")}), each with a download and an upload of up to{" "}
          {MLAB.maxMs / 1000} s, using at most {size(mostBytes(chosen.length))} in all.
        </p>
      </Dialog>
      {session.results.length ? (
        <DataTable<PlaceResult>
          caption="Results by place"
          code="ms / Mbps"
          rowLabel={(row) => row.place.label}
          rows={session.results}
          columns={[
            {
              id: "place",
              header: "Server",
              rowHeader: true,
              cell: (row) =>
                row.server
                  ? `${row.server.city}${row.server.country ? `, ${row.server.country}` : ""}`
                  : session.current?.place === row.place.id
                    ? `${row.place.label}: finding a server…`
                    : row.place.label,
            },
            {
              id: "rtt",
              header: "Round trip",
              numeric: true,
              cell: (row) => (row.rtt === undefined ? "" : `${row.rtt.toFixed(0)} ms`),
            },
            {
              id: "download",
              header: "Download",
              numeric: true,
              cell: (row) => rateCell(row, "download", session),
            },
            {
              id: "upload",
              header: "Upload",
              numeric: true,
              cell: (row) => rateCell(row, "upload", session),
            },
          ]}
        />
      ) : null}
      {failed.length ? (
        <div className="hs-note">
          <Causes failures={failed} />
        </div>
      ) : null}
      {session.status === "cancelled" ? (
        <p className="hs-note">Cancelled. Places that finished keep their results.</p>
      ) : null}
      {session.results.length ? (
        <p className="hs-note">
          Round trip is the lowest the server’s kernel saw. One connection each way, as M-Lab’s test
          runs it; your line’s own speed is the measurement above.
        </p>
      ) : null}
    </Panel>
  );
}
