/**
 * The person's connection: Cloudflare's trace, read on open, then a measurement the person starts, with partial
 * results kept and a truthful HTTP/3 experiment. Each panel is one section below; the run and its rules are in
 * live/connection.ts and live/connection-model.ts.
 */
import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { definePane, useActivity, useCommands, type PaneProps } from "jali-layout/react";
import { Alert } from "#src/vendor/cyberspec/components/ui/alert.tsx";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Feed } from "#src/vendor/cyberspec/components/ui/feed.tsx";
import { HexStat, HexStatGroup } from "#src/vendor/cyberspec/components/ui/hex-stat.tsx";
import { Meter } from "#src/vendor/cyberspec/components/ui/meter.tsx";
import { Panel } from "#src/vendor/cyberspec/components/ui/panel.tsx";
import { Readout } from "#src/vendor/cyberspec/components/ui/readout.tsx";
import { SignalGraph } from "#src/vendor/cyberspec/components/ui/signal-graph.tsx";
import { Terminal } from "#src/vendor/cyberspec/components/ui/terminal.tsx";
import { Tooltip } from "#src/vendor/cyberspec/components/ui/tooltip.tsx";
import {
  cancelConnection,
  connectionStore,
  loadTrace,
  phaseOf,
  PROBES,
  runConnection,
  type ConnectionSession,
} from "#src/live/connection.ts";
import type { Direction } from "#src/live/http.ts";
import {
  bufferbloat,
  bufferGrade,
  ENOUGH,
  H3_TEXT,
  keyExchange,
  latencyStats,
  onH3,
  RUN,
  type Loaded,
  type TcpStats,
} from "#src/live/connection-model.ts";
import { linkStore } from "#src/live/link.ts";
import { RemoteState } from "#src/ui/molecules/remote-state.tsx";
import { Empty, Failed, Loading } from "#src/ui/molecules/states.tsx";
import { Causes } from "./causes";
import { useStore } from "#src/ui/lib/use-store.ts";
import { Live } from "#src/ui/atoms/badges.tsx";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";
import { Gauge, gaugeNote } from "./gauge";
import { WorldPanel } from "./world";

const ms = (value: number | undefined) =>
  value === undefined ? "Not exposed" : `${value.toFixed(2)} ms`;
const run = () => void runConnection();

function ConnectionPane({ paused }: PaneProps) {
  const session = useStore(connectionStore);
  const running = session.status === "running";
  // One measurement holds the link at a time (live/link.ts).
  const link = useStore(linkStore);
  useActivity(running ? "working" : session.errors.length ? "error" : "idle");
  useEffect(() => {
    if (!paused && session.trace.status === "idle") void loadTrace();
  }, [paused, session.trace.status]);
  useCommands([
    {
      id: "measure.run",
      title: "Run connection measurement",
      disabled: link ? "A measurement is already running" : false,
      run,
    },
    {
      id: "measure.cancel",
      title: "Cancel connection measurement",
      disabled: running ? false : "No measurement running",
      run: cancelConnection,
    },
  ]);
  const bloat = bufferbloat(session.idle, session.downloadLatency, session.uploadLatency);
  return (
    <PaneBody className="live-measure live-connection">
      <header className="live-measure-head">
        <div>
          <h2>Your connection</h2>
          <p>
            One browser, one path to Cloudflare. Conditions here are a sample, not your ISP’s line
            rate.
          </p>
        </div>
        <Live>Live · Cloudflare</Live>
      </header>
      <RunPanel session={session} idle={bloat.idle} blocked={link === "mlab"} />
      {/* The results appear once there is something to show: before a run, or after one that reached nothing, they
          would be seven empty panels. */}
      {session.status === "idle" || session.status === "unreachable" ? null : (
        <>
          <LatencyPanel session={session} idle={bloat.idle} />
          <BufferbloatPanel down={bloat.down} up={bloat.up} worst={bloat.worst} />
          <ThroughputPanel session={session} />
          <ServerPanel tcp={session.tcp} />
          <Http3Panel session={session} />
        </>
      )}
      <WorldPanel />
      <TracePanel session={session} />
      {session.log.length ? (
        <Terminal label="Measurement log" lines={session.log} busy={running} height="18rem" />
      ) : null}
    </PaneBody>
  );
}

function TracePanel({ session }: { session: ConnectionSession }) {
  return (
    <Panel
      title="Connection facts"
      actions={
        <Button
          size="sm"
          onClick={() => void loadTrace()}
          disabled={session.trace.status === "loading"}
        >
          Refresh trace
        </Button>
      }
    >
      <RemoteState label="Cloudflare trace" value={session.trace} retry={() => void loadTrace()}>
        {(trace) => (
          <>
            <dl className="live-facts">
              {[
                ["Public IP", trace.ip],
                ["Cloudflare colo", trace.colo],
                ["Country (IP geolocation)", trace.loc],
                ["HTTP to speed.cloudflare.com", trace.http],
                ["TLS", trace.tls],
                ["Key exchange", keyExchange(trace.kex)],
                ["WARP", trace.warp],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value ?? "Not reported"}</dd>
                </div>
              ))}
            </dl>
            <p className="live-note">
              Trace reports the address Cloudflare sees; VPNs and proxies change it. Country is
              inferred from that address. WARP is Cloudflare’s tunnel status. The speed origin may
              use HTTP/1.1 while other origins use HTTP/3.
            </p>
          </>
        )}
      </RemoteState>
    </Panel>
  );
}

type IdleStats = ReturnType<typeof latencyStats>;

const DIRECTIONS = ["download", "upload"] as const satisfies readonly Direction[];

function RunPanel({
  session,
  idle,
  blocked,
}: {
  session: ConnectionSession;
  idle: IdleStats;
  /** The M-Lab comparison is running. */
  blocked: boolean;
}) {
  const running = session.status === "running";
  const phase = phaseOf(session);
  const { download: down, upload: up } = session.transfers;
  const measuring =
    running && (session.stage === "download" || session.stage === "upload")
      ? session.stage
      : undefined;
  return (
    <Panel
      title="Measure the path"
      // While it runs, the loading line below names the stage, so the badge would say it twice.
      actions={running ? undefined : <Badge tone="mute">{phase}</Badge>}
    >
      {/* The answer first: once there are figures, they lead the panel. */}
      {idle || down || up || measuring ? (
        <div className="live-readouts">
          {idle ? (
            <Readout label="Idle median" value={idle.median} precision={1} unit="ms" />
          ) : null}
          {DIRECTIONS.map((direction) =>
            session.transfers[direction] || measuring === direction ? (
              <Gauge
                key={direction}
                direction={direction}
                transfer={session.transfers[direction]}
                live={measuring === direction}
              />
            ) : null,
          )}
        </div>
      ) : null}
      {running ? <Loading label={phase} /> : null}
      {session.status === "cancelled" ? (
        <Alert title="Cancelled" tone="info">
          Partial samples are retained. Run again starts a new measurement.
        </Alert>
      ) : null}
      {/* Run again, under it, is the retry. */}
      {session.status === "unreachable" ? (
        <Failed title="Couldn’t reach Cloudflare">
          <Causes failures={session.errors} />
          <p>The transfers and the HTTP/3 check weren’t run: they go to Cloudflare too.</p>
        </Failed>
      ) : session.errors.length ? (
        <Failed title="Some stages were unavailable">
          <Causes failures={session.errors} />
        </Failed>
      ) : null}
      <div className="live-actions">
        <Tooltip
          content={`${RUN.idleSamples} idle samples, download and upload until steady, latency under load, then an HTTP/3 check`}
        >
          <Button tone="primary" size="lg" disabled={running || blocked} onClick={run}>
            {session.status === "idle" ? "Run" : "Run again"}
          </Button>
        </Tooltip>
        {running ? <Button onClick={cancelConnection}>Cancel</Button> : null}
      </div>
      {/* What a run costs, said before it starts; after, a short line. */}
      <p className={session.status === "idle" ? "live-say" : "live-note"}>
        Each direction runs until its rate and latency hold steady, for at most{" "}
        <strong>
          {RUN.maxMs / 1000} s or {RUN.maxBytes / 1_000_000} MB
        </strong>
        . A faster link uses more data: about 40 MB each way at 100 Mbps.
      </p>
      {session.status === "idle" ? (
        <p className="live-note">
          For a fair baseline, pause other downloads and keep this tab in front while it runs.
        </p>
      ) : null}
      {session.finishedAt ? (
        <p className="live-note">
          Finished {new Date(session.finishedAt).toLocaleTimeString()}. Download and upload are the
          median half-second rate after each direction’s first second, which is TCP’s ramp-up. Kept
          until you reload; run again after changing network.
        </p>
      ) : null}
    </Panel>
  );
}

const SERIES = [
  { key: "idle", name: "Idle", label: "Idle requests" },
  { key: "downloadLatency", name: "Down", label: "Requests during download" },
  { key: "uploadLatency", name: "Up", label: "Requests during upload" },
] as const;

function LatencyPanel({ session, idle }: { session: ConnectionSession; idle: IdleStats }) {
  const [graph, setGraph] = useState<(typeof SERIES)[number]["key"]>("idle");
  const series = SERIES.find((s) => s.key === graph) ?? SERIES[0];
  return (
    <Panel title="Latency under the lens">
      <p className="live-note">
        {session.probe === PROBES[1]
          ? `${PROBES[0].host} did not answer, so these are small GETs to speed.cloudflare.com, which go through a Cloudflare Worker and add its time.`
          : `Small no-store GETs to ${PROBES[0].host}/cdn-cgi/trace, answered at Cloudflare's edge on a connection of their own, so they never wait behind a transfer.`}{" "}
        This is fetch elapsed time, including browser overhead, not ICMP ping.
      </p>
      <HexStatGroup
        label="Choose latency series; values are completed sample counts"
        columns={3}
        minSize={70}
      >
        {SERIES.map((s) => (
          <HexStat
            key={s.key}
            name={s.name}
            value={session[s.key].length}
            selected={graph === s.key}
            onClick={() => setGraph(s.key)}
          />
        ))}
      </HexStatGroup>
      <SignalGraph
        label={series.label}
        data={session[series.key]}
        unit="ms"
        min={0}
        max={500}
        precision={1}
        live={session.status === "running"}
      />
      <p className="live-note">
        Fixed 0–500 ms graph; larger values clip visually, but remain in the statistics.
      </p>
      {idle ? (
        <dl className="live-facts live-facts-compact">
          <div>
            <dt>Minimum</dt>
            <dd>{ms(idle.min)}</dd>
          </div>
          <div>
            <dt>p90 (nearest rank)</dt>
            <dd>{ms(idle.p90)}</dd>
          </div>
          <div>
            <dt>Jitter (mean |Δ consecutive|)</dt>
            <dd>{ms(idle.jitter)}</dd>
          </div>
        </dl>
      ) : (
        <Empty title="No latency samples yet">Press Run to collect a baseline.</Empty>
      )}
    </Panel>
  );
}

function LoadedFigure({ label, loaded }: { label: string; loaded: Loaded }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {loaded.median === undefined ? "No samples" : ms(loaded.median)} · n={loaded.count}
        {loaded.added === undefined
          ? ""
          : ` · ${loaded.added.toFixed(1)} ms added · grade ${bufferGrade(loaded.added)}`}
      </dd>
    </div>
  );
}

function BufferbloatPanel({ down, up, worst }: { down: Loaded; up: Loaded; worst?: number }) {
  return (
    <Panel title="Loaded latency / bufferbloat">
      <dl className="live-facts">
        <LoadedFigure label="Download loaded median" loaded={down} />
        <LoadedFigure label="Upload loaded median" loaded={up} />
      </dl>
      {worst !== undefined ? (
        <>
          <Readout
            label={`Worst loaded − idle · grade ${bufferGrade(worst)}`}
            value={worst}
            precision={1}
            unit="ms"
            tone={worst < 30 ? "ok" : "flag"}
          />
          <Meter
            label="Added latency (negative deltas shown as zero on gauge)"
            value={Math.max(0, worst)}
            max={Math.max(250, worst)}
            high={100}
            highLabel="Queueing"
            format={(value) => `${value.toFixed(1)} ms`}
          />
        </>
      ) : (
        <Empty title="Grade needs enough samples">
          At least {ENOUGH.idle} idle and {ENOUGH.loaded} completed requests in each loaded
          direction. Very short transfers may finish before enough loaded pings complete.
        </Empty>
      )}
      <p className="live-note">
        Lab scale for max(download median, upload median) − idle median: A &lt;5 ms; B 5–&lt;30; C
        30–&lt;60; D 60–&lt;100; E 100–200; F &gt;200. A negative delta is sampling variation.
        Loaded samples are taken during each transfer from its second second on, and it keeps going
        until they stop rising, so a deep queue has time to fill.
      </p>
      <Alert title="If delay rises under load" tone="info">
        Enable Smart Queue Management (SQM) with fq_codel or CAKE on the router and set its shaper
        slightly below the sustained access rate. Compare over Ethernet to separate Wi-Fi contention
        from the WAN queue.
      </Alert>
    </Panel>
  );
}

const THROUGHPUT = [
  { key: "download", name: "Down", label: "Download Mbps per half second" },
  { key: "upload", name: "Up", label: "Upload Mbps per half second" },
] as const;

/** Each direction's half-second rates: the ramp-up, then the plateau the result is read from. */
function ThroughputPanel({ session }: { session: ConnectionSession }) {
  const [shown, setShown] = useState<Direction>("download");
  const series = THROUGHPUT.find((s) => s.key === shown) ?? THROUGHPUT[0];
  const transfer = session.transfers[shown];
  const live = session.status === "running" && session.stage === shown;
  const top = Math.max(1, ...(transfer?.windows ?? [0]));
  return (
    <Panel title="Throughput over time">
      <HexStatGroup
        label="Choose a direction; values are its result in Mbps"
        columns={2}
        minSize={70}
      >
        {THROUGHPUT.map((s) => (
          <HexStat
            key={s.key}
            name={s.name}
            value={Math.round(session.transfers[s.key]?.rate ?? 0)}
            selected={shown === s.key}
            onClick={() => setShown(s.key)}
          />
        ))}
      </HexStatGroup>
      {transfer?.windows.length ? (
        <>
          <SignalGraph
            label={series.label}
            data={transfer.windows}
            unit="Mbps"
            min={0}
            max={top * 1.15}
            precision={1}
            live={live}
          />
          <p className="live-note">{gaugeNote(transfer, live)}</p>
        </>
      ) : (
        <Empty title="No transfer yet">
          Each direction’s half-second rates appear here as it runs, including a partial run.
        </Empty>
      )}
      <p className="live-note">
        The first second is TCP’s slow start, and is left out of the result. Each direction runs on{" "}
        {RUN.connections} connections and stops once {RUN.settleWindows} half-seconds in a row agree
        within {RUN.settleBand * 100}% and latency under load has stopped rising: a router’s queue
        can go on filling after the rate is flat. A rate that never settles usually means loss or
        other traffic on the link.
      </p>
      {shown === "upload" ? (
        <p className="live-note">
          The upload line is what the server confirmed, not what your browser handed to its send
          buffer, so it trails the transfer by up to a request.
        </p>
      ) : null}
    </Panel>
  );
}

/** What each of Cloudflare's TCP figures is, as the server reports it (`cfL4`). */
const TCP_FIGURES: [keyof TcpStats, string, string, string][] = [
  ["rtt", "Smoothed TCP RTT", "Cloudflare’s estimate of the round trip to this browser.", "ms"],
  ["min_rtt", "Minimum TCP RTT", "Lowest server-observed RTT on this connection.", "ms"],
  ["rtt_var", "RTT variation", "TCP’s smoothed RTT variation, not the fetch jitter above.", "ms"],
  ["cwnd", "Congestion window", "How many TCP segments may be in flight.", "segments"],
  ["retrans", "Retransmissions", "Segments retransmitted on this connection.", "segments"],
  ["lost", "Lost", "Segments the sender has marked lost.", "segments"],
  [
    "delivery_rate",
    "Delivery rate",
    "Server’s recent delivery estimate in bytes per second.",
    "B/s",
  ],
];

function ServerPanel({ tcp }: { tcp?: TcpStats }) {
  return (
    <Panel title="What the server sees">
      {tcp ? (
        <dl className="live-facts">
          {TCP_FIGURES.map(([key, label, explanation, unit]) => {
            const value = tcp[key];
            return (
              <div key={key}>
                <dt>
                  {label} <code>{key}</code>
                  <span className="live-note">{explanation}</span>
                </dt>
                <dd>
                  {value === undefined
                    ? "Not reported"
                    : `${value.toLocaleString(undefined, { maximumFractionDigits: 3 })} ${unit}`}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <Empty title="TCP statistics not available yet">
          Run the test. Cloudflare’s Server-Timing cfL4 description must be exposed to this browser;
          QUIC paths may omit TCP fields.
        </Empty>
      )}
      <p className="live-note">
        Latest cfL4 snapshot from a transfer’s response on the speed endpoint, not lifetime totals
        for your network. RTT values are converted from µs to ms.
      </p>
    </Panel>
  );
}

function Http3Panel({ session }: { session: ConnectionSession }) {
  const lines = session.log.filter((line) => line.stage === "h3");
  return (
    <Panel title="Can this browser reach HTTP/3?">
      <p>
        Read trace on cloudflare-dns.com → make one DoH query on that origin (advertises Alt-Svc) →
        read trace up to four more times. Each observed protocol is evidence for this origin only.
      </p>
      {lines.length ? (
        <Feed
          label="HTTP/3 experiment steps"
          live={session.stage === "h3"}
          items={lines.map((line) => ({
            id: line.id,
            time: line.time,
            actor: "cloudflare-dns.com",
            text: line.text,
            tone: line.kind === "warn" ? "flag" : "signal",
          }))}
        />
      ) : (
        <Empty title="HTTP/3 check has not run">
          It runs after the transfers when you press Run. An HTTPS DNS record advertising h3 alone
          would not prove that this browser used it.
        </Empty>
      )}
      {session.h3 ? (
        <Alert title="Observed outcome" tone={onH3(session.h3) ? "success" : "info"}>
          {H3_TEXT[session.h3]}
        </Alert>
      ) : null}
    </Panel>
  );
}

export const connection = definePane("connection", {
  title: "Connection",
  icon: Activity,
  width: { min: 300, comfortable: 540 },
  Component: ConnectionPane,
});
