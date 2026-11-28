/**
 * A Wi-Fi scan as a channel tuner: your link on one scale, the answer (which channel to move to) in one line, and a
 * tuner to see why: a window you slide across the band, which lights up every network it would collide with and
 * reads out how busy that block would be against where you are now. The numbers come from scans/channels.ts, which
 * says what its model leaves out. Opened from the Scans pane; a Wi-Fi pane linked to it follows the scan selected there.
 */
import { useId, useState } from "react";
import { useCommands, usePaneState } from "jali-layout/react";
import { Wifi } from "lucide-react";
import { Alert } from "#src/vendor/cyberspec/components/ui/alert.tsx";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "#src/vendor/cyberspec/components/ui/data-table.tsx";
import { Readout } from "#src/vendor/cyberspec/components/ui/readout.tsx";
import { SegmentedControl } from "#src/vendor/cyberspec/components/ui/segmented-control.tsx";
import { Tabs } from "#src/vendor/cyberspec/components/ui/tabs.tsx";
import {
  analyseWifi,
  BANDS,
  bandName,
  channelList,
  nameOf,
  signalBars,
  signalQuality,
  snrQuality,
  WIDTHS,
  type BandReport,
} from "#src/scans/channels.ts";
import type { Band, WifiNetwork } from "#src/scans/types.ts";
import { plural } from "#src/format.ts";
import { Empty } from "#src/ui/molecules/states.tsx";
import { defineScanPane, type ScanPaneProps } from "../scan-pane";
import { ChannelTuner } from "./tuner";
import { LinkGauge } from "./link-gauge";
import {
  bestAt,
  blockName,
  centreOf,
  noiseFloor,
  openingStop,
  stopNear,
  stopOf,
  tunerStops,
} from "./tuner-model";

const isBand = (v: unknown): Band | undefined => BANDS.find((b) => b === v);

/**
 * Your link, said once: who you are connected to, how strong the signal is in one figure, and the gauge that says
 * what that figure means. The verdict is the gauge's lit band rather than a badge beside the figure, and the headroom
 * over the noise is the gauge's bracket rather than a second figure, so nothing on the card repeats.
 */
function Own({ me }: { me: WifiNetwork }) {
  const signal = me.signalDbm !== undefined ? signalQuality(me.signalDbm) : undefined;
  const snr =
    me.signalDbm !== undefined && me.noiseDbm !== undefined
      ? me.signalDbm - me.noiseDbm
      : undefined;
  const snrQ = snr !== undefined ? snrQuality(snr) : undefined;
  const specs = [
    me.phy,
    me.band ? bandName(me.band) : undefined,
    me.channel !== undefined ? `ch ${me.channel}` : undefined,
    me.widthMHz !== undefined ? `${me.widthEstimated ? "~" : ""}${me.widthMHz} MHz` : undefined,
    me.rateMbps !== undefined ? `${me.rateMbps} Mbps` : undefined,
  ].filter(Boolean);
  // Two Wi-Fi panes can be open (comparing scans): ids of their own.
  const titleId = useId();

  return (
    <section className="own" data-tone={signal?.tone} aria-labelledby={titleId}>
      <div className="own-bay">
        <div className="own-head">
          <h3 className="own-kicker" id={titleId}>
            Your connection
          </h3>
          <strong className="own-ssid">{nameOf(me)}</strong>
          {/* Each spec holds together ("1201 Mbps", "ch 149"): a narrow pane breaks the line between them. */}
          {specs.length ? (
            <span className="own-where mono">
              {specs.map((spec) => spec?.replaceAll(" ", "\u00a0")).join(" · ")}
            </span>
          ) : null}
        </div>
        {me.signalDbm !== undefined && signal ? (
          <div className="own-figure">
            <Readout label="Signal" value={me.signalDbm} unit="dBm" tone={signal.tone} />
          </div>
        ) : null}
      </div>

      <div className="own-scale">
        {me.signalDbm !== undefined && signal ? (
          <>
            <LinkGauge signalDbm={me.signalDbm} noiseDbm={me.noiseDbm} />
            <p className="own-note">
              <span>
                {signal.note}
                {snrQ ? ` ${snrQ.note}` : ""}
              </span>
            </p>
          </>
        ) : (
          <p className="own-note">
            <span>This scan did not report a signal strength for your network.</span>
          </p>
        )}
      </div>
    </section>
  );
}

/** The answer, in one line, with the one thing that might change it, and a way to see it on the tuner. */
function Verdict({ report, onShow }: { report: BandReport; onShow: () => void }) {
  const lineId = useId();
  const rec = report.recommendation;
  if (!rec) return null;
  const { best, current, alreadyBest, nonDfs } = rec;
  const verb = alreadyBest ? "Stay on" : current ? "Move to" : "Best here:";
  const wide = report.networks.find((n) => n.current)?.widthMHz;
  return (
    <section className="verdict" data-tone={alreadyBest ? "ok" : "flag"} aria-labelledby={lineId}>
      <span className="verdict-kicker">Suggestion</span>
      <div className="verdict-main">
        <p className="verdict-line" id={lineId}>
          {verb} <b>{blockName(best.block)}</b>
          <span className="verdict-width"> at {rec.widthMHz} MHz</span>
        </p>
        <p className="verdict-why">
          {alreadyBest
            ? rec.choices === 1
              ? `It is the only ${rec.widthMHz} MHz block allowed ${report.country ? `in ${report.country}` : "where you are"}: ${best.congestion}% congestion.`
              : `Nothing at ${rec.widthMHz} MHz is quieter: ${best.congestion}% congestion.`
            : current
              ? `${best.congestion}% congestion there, against ${current.congestion}% where you are now.`
              : `${best.congestion}% congestion, the quietest at ${rec.widthMHz} MHz.`}
          {nonDfs && !alreadyBest
            ? ` It is DFS, so some older devices cannot join; the best without DFS is ${blockName(nonDfs.block)} at ${nonDfs.congestion}%.`
            : ""}
          {report.band === "2.4" && wide && wide >= 40
            ? " You are on 40 MHz here, which takes two of the three clean channels: use 20 MHz and leave speed to 5 GHz."
            : ""}
        </p>
      </div>
      {!alreadyBest ? (
        <Button tone="flag" size="sm" onClick={onShow} className="verdict-show">
          Tune to it
        </Button>
      ) : null}
    </section>
  );
}

function columns(
  pick: (index: number) => void,
): DataTableColumn<{ id: string; net: WifiNetwork }>[] {
  return [
    {
      id: "name",
      header: "Network",
      rowHeader: true,
      sort: (r) => nameOf(r.net).toLowerCase(),
      cell: (r) => (
        <span className="net-name">
          <button
            type="button"
            className="scan-pick"
            data-hidden={r.net.ssid ? undefined : ""}
            title="Tune to it"
            onClick={() => pick(Number(r.id))}
          >
            {nameOf(r.net)}
          </button>
          {r.net.current ? <Badge tone="signal">You</Badge> : null}
        </span>
      ),
    },
    {
      id: "ch",
      header: "Ch",
      numeric: true,
      sort: (r) => r.net.channel ?? 0,
      cell: (r) => r.net.channel ?? "?",
    },
    {
      id: "width",
      header: "Width",
      numeric: true,
      sort: (r) => r.net.widthMHz ?? 0,
      cell: (r) => (
        <span
          title={
            r.net.widthEstimated
              ? "The scan did not report the width: assumed from the band and radio type"
              : undefined
          }
        >
          {r.net.widthEstimated ? "~" : ""}
          {r.net.widthMHz} MHz
        </span>
      ),
    },
    {
      id: "signal",
      header: "Signal",
      numeric: true,
      sort: (r) => r.net.signalDbm ?? -200,
      cell: (r) => {
        const dbm = r.net.signalDbm;
        if (dbm === undefined) return "—";
        const q = signalQuality(dbm);
        // Bars, as a phone shows them; the quality word is in the title and read out after the figure.
        return (
          <span className="net-signal" data-tone={q.tone} title={q.label}>
            {dbm} dBm
            <span className="net-bars" data-bars={signalBars(dbm)} aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
            <span data-sr-only>, {q.label.toLowerCase()}</span>
          </span>
        );
      },
    },
    {
      id: "security",
      header: "Security",
      sort: (r) => r.net.security ?? "",
      cell: (r) => r.net.security ?? "—",
    },
    { id: "phy", header: "Radio", cell: (r) => r.net.phy?.replace("802.11", "") ?? "—" },
  ];
}

const WIDTH_HINT =
  "Each doubling is up to twice as fast, but adds 3 dB of noise and twice the room for collisions.";

function BandView({ report }: { report: BandReport }) {
  const mine = report.networks.find((n) => n.current);
  const rec = report.recommendation;
  const [width, setWidth] = useState(rec?.widthMHz ?? 20);
  const stops = tunerStops(report.band, width);
  const [tuned, setTuned] = useState<number>(() => openingStop(report, stops));
  const [spot, setSpot] = useState<number | undefined>();
  const at = Math.max(
    0,
    stops.findIndex((b) => b.primary === tuned),
  );
  const tune = (i: number) => setTuned(stops[i]?.primary ?? tuned);

  const nets = report.networks.map((net, index) => ({ net, index }));
  const rows = nets.map((m) => ({ id: String(m.index), net: m.net }));
  const guessed = report.networks.some((n) => n.widthEstimated);
  const mineStop = mine ? stopOf(stops, mine) : undefined;
  const bestAtWidth = bestAt(report, width);

  const changeWidth = (w: number) => {
    const here = stops[at];
    const centre = here ? centreOf(here) : 0;
    const next = tunerStops(report.band, w);
    setWidth(w);
    setTuned(next[stopNear(next, centre)]?.primary ?? 0);
  };
  const showBest = () => {
    if (!rec) return;
    setWidth(rec.widthMHz);
    setTuned(rec.best.block.primary);
  };
  const pick = (index: number) => {
    const net = report.networks[index];
    if (!net) return;
    setSpot(index);
    const s = stopOf(stops, net);
    if (s !== undefined) setTuned(stops[s]!.primary);
  };

  return (
    <div className="band">
      {rec ? <Verdict report={report} onShow={showBest} /> : null}
      <section className="tuner-panel" aria-label={`${bandName(report.band)} tuner`}>
        <div className="tuner-controls">
          <div className="tuner-controls-bar">
            {report.band === "2.4" ? (
              <p className="scan-note tuner-lesson">
                Channels are 5 MHz apart but each is 20 MHz wide, so only 1, 6 and 11 stay clear of
                each other. Slide the window to see the overlap.
              </p>
            ) : (
              <SegmentedControl
                label="Block width"
                value={String(width)}
                onValueChange={(v) => v && changeWidth(Number(v))}
                options={WIDTHS[report.band].map((w) => ({ value: String(w), label: `${w} MHz` }))}
              />
            )}
            <div className="tuner-jumps">
              {mineStop !== undefined ? (
                <Button
                  tone="signal"
                  size="sm"
                  className="tuner-jump"
                  data-at={at === mineStop ? "" : undefined}
                  onClick={() => tune(mineStop)}
                >
                  Your channel
                </Button>
              ) : null}
              {bestAtWidth ? (
                <Button
                  tone="secondary"
                  size="sm"
                  className="tuner-jump tuner-jump-best"
                  data-at={stops[at]?.primary === bestAtWidth.primary ? "" : undefined}
                  onClick={() => setTuned(bestAtWidth.primary)}
                >
                  {/* One flex item, so the button's gap doesn't open between the figure and its unit. */}
                  <span>
                    Best at {width}
                    <span className="live-unit">{"\u00a0"}MHz</span>
                  </span>
                </Button>
              ) : null}
            </div>
          </div>
          {report.band !== "2.4" ? <p className="scan-note tuner-hint">{WIDTH_HINT}</p> : null}
        </div>
        <ChannelTuner
          band={report.band}
          nets={nets}
          stops={stops}
          at={at}
          onTune={tune}
          mine={rec?.current}
          best={bestAtWidth}
          allowed={
            report.allowed ? { channels: report.allowed, country: report.country } : undefined
          }
          noiseDbm={noiseFloor(report)}
          spot={spot}
        />
        <p className="tuner-foot">
          {report.allowed
            ? `Your computer may use channels ${channelList(report.band, report.allowed)} on this band${report.country ? ` (country ${report.country})` : ""}. The others are struck through and never suggested.`
            : "Which channels you may use depends on your country, which this scan does not say: check the router's list."}
        </p>
      </section>
      {guessed ? (
        <p className="scan-note">
          This scan does not report channel widths, so networks are drawn at a typical width for
          their band and radio type (marked ~ in the table). Treat overlaps on 5 and 6 GHz as
          indicative.
        </p>
      ) : null}
      <DataTable
        caption={`${bandName(report.band)} networks`}
        rowLabel={(r) => nameOf(r.net)}
        columns={columns(pick)}
        rows={rows}
        selected={spot !== undefined ? [String(spot)] : []}
        defaultSort={{ column: "signal", direction: "descending" }}
        className="net-table"
      />
    </div>
  );
}

function WifiView({ loaded }: ScanPaneProps<"wifi">) {
  const networks = loaded.scan.networks;
  const reports = analyseWifi(networks, loaded.scan.allowed, loaded.scan.country);
  const mine = networks.find((n) => n.current);
  const redacted = networks.some((n) => n.redacted);
  const unplaced = networks.filter((n) => n.channel === undefined).length;
  const [band, setBand] = usePaneState<Band>("band", mine?.band ?? "5", { parse: isBand });
  const shown = reports.find((r) => r.band === band) ?? reports[0];

  useCommands([
    ...reports.map((r) => ({
      id: `band-${r.band}`,
      title: `Show ${bandName(r.band)}`,
      run: () => setBand(r.band),
    })),
    {
      id: "copy-suggestion",
      title: "Copy suggested channel",
      disabled: shown?.recommendation ? false : "No suggestion for this band",
      run: () => {
        const b = shown?.recommendation?.best;
        if (b)
          void navigator.clipboard?.writeText(
            `${bandName(b.block.band)}: ${blockName(b.block)} at ${b.block.widthMHz} MHz`,
          );
      },
    },
  ]);

  return (
    <>
      {redacted ? (
        <Alert tone="info" title="Names hidden by macOS">
          macOS shows every network name as {"<redacted>"} unless the app scanning has Location
          Services permission, and on macOS 26 a terminal cannot get it. Channels and signal
          strength do not depend on it, so the map and the suggestion below are complete.
        </Alert>
      ) : null}
      {unplaced ? (
        <p className="scan-note">
          {plural(unplaced, "network")} in this scan did not report a channel and{" "}
          {unplaced === 1 ? "is" : "are"} not drawn.
        </p>
      ) : null}
      {mine ? <Own me={mine} /> : null}
      {reports.length === 0 || !shown ? (
        <Empty title="Nothing to place on a map">
          None of the networks in this scan reported a channel.
        </Empty>
      ) : (
        <Tabs
          label="Band"
          value={shown.band}
          onValueChange={(v) => v && setBand(isBand(v) ?? shown.band)}
          tabs={reports.map((r) => ({
            value: r.band,
            label: bandName(r.band),
            flag: String(r.networks.length),
            content: <BandView key={`${loaded.id}-${r.band}`} report={r} />,
          }))}
        />
      )}
    </>
  );
}

export const wifi = defineScanPane("wifi", {
  title: "Wi-Fi",
  icon: Wifi,
  width: { min: 320, comfortable: 640 },
  Body: WifiView,
});
