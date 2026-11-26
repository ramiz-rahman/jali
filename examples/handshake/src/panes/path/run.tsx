/**
 * A traceroute as the run it was: one wire from you to the target, top to bottom in TTL order, with every hop a node
 * on it. The stretches of the path are gates you cross (your network, your ISP's carrier NAT, the public internet),
 * each saying in a line what changes there. The wire is longer where a hop adds latency, so a long link looks long
 * and is labelled with the most fibre it could be; it is dashed through a hop that never answered, since nothing
 * was measured there. Each hop says what it is in a word or two; the chosen one opens beneath itself with the rest.
 *
 * When the scan first shows (and on Replay) a sweep runs the trace again: a probe travels the wire, taking longer
 * where the latency is, and each hop resolves as it is reached. It runs only at a CyberSpec FX level that moves;
 * any key, click or Skip ends it.
 *
 * The run is the hop list: one tab stop, a listbox whose options are the hops (arrows, J/K, Home/End; the pane
 * adds N). The sweep's probe is decoration and hidden from assistive technology.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { sfx } from "#src/vendor/cyberspec/lib/sound.ts";
import { fmtMs, type HopRow, type PathSummary } from "#src/scans/path-analysis.ts";
import { pad2 } from "#src/format.ts";
import { useAnimationFrame, useFxMoves } from "#src/ui/lib/motion.ts";
import { Decoded } from "#src/ui/molecules/decoded.tsx";
import {
  GATE,
  runLayout,
  sweepSeconds,
  type GateZone,
  type RunStep,
  type WireKind,
} from "./run-model";
import type { Zone } from "./run-model";

/** Scans whose sweep has run in this visit: it plays once on first sight, then only on Replay. */
const played = new Set<string>();

const ZONE_WIRE: Record<Zone, string> = {
  home: "var(--cy-signal)",
  carrier: "var(--cy-flag)",
  internet: "var(--run-net)",
  destination: "var(--cy-ok)",
};

const wireColor = (kind: WireKind | undefined, zone: Zone | undefined) =>
  kind === undefined
    ? "transparent"
    : kind === "loss"
      ? "var(--cy-accent)"
      : kind === "jump"
        ? "var(--cy-flag)"
        : kind === "gap"
          ? "var(--cy-ink-mute)"
          : zone
            ? ZONE_WIRE[zone]
            : "var(--run-net)";

const addrOf = (r: HopRow) => r.hop.name ?? r.hop.ip ?? "* * *";

/** A gate: its title is part of the hop's name, its line the hop's description (hence hidden and referenced). */
function Gate({ zone, lineId }: { zone: GateZone; lineId: string }) {
  return (
    <div className="run-gate" data-zone={zone}>
      <span className="run-gate-mark" aria-hidden />
      <span className="run-gate-text">
        <b>
          {GATE[zone].title}
          <span data-sr-only>. </span>
        </b>
        <span id={lineId} aria-hidden>
          {GATE[zone].line}
        </span>
      </span>
    </div>
  );
}

/**
 * One fact under a hop. Screen readers hear the card as the hop's description, in one run of text, so the label and
 * the value are said with the punctuation the layout shows by position: "Range: CGNAT 100.64/10. Probes: …".
 */
function Fact({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
  return (
    <>
      <dt>
        {label}
        <span data-sr-only>: </span>
      </dt>
      <dd className={mono ? "run-mono" : undefined}>
        {children}
        <span data-sr-only>.</span>
      </dd>
    </>
  );
}

/**
 * The selected hop in detail. Under it in the list (with `id`) it is the option's description, read all at once and
 * hidden from the tree, as an option's contents can't be moved through. Without `id` it is the copy after the list
 * that a screen reader reads line by line, and copies an address from.
 */
function Inspect({ r, s, id }: { r: HopRow; s: RunStep; id?: string }) {
  const hop = r.hop;
  return (
    <div className="run-inspect" id={id} aria-hidden={id ? true : undefined}>
      <div className="run-inspect-card">
        {r.notes.length > 1 ? (
          <ul className="run-notes">
            {r.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : r.notes.length ? (
          <p className="run-notes">{r.notes[0]}</p>
        ) : (
          <p className="run-notes">
            {r.isDestination
              ? "The target answered, so the whole path works. Its round trip is the delay you feel using it: every request waits at least this long."
              : (r.ip?.note ?? "Nothing unusual at this hop.")}
          </p>
        )}
        <dl className="run-facts">
          {hop.ip && hop.name ? (
            <Fact label="Address" mono>
              {[hop.ip, ...hop.alsoIps].join(", ")}
            </Fact>
          ) : null}
          {r.ip?.range ? (
            <Fact label="Range">
              <b>{r.ip.label}</b> <span className="run-mono">{r.ip.range}</span>
            </Fact>
          ) : null}
          {!r.silent ? (
            <Fact label="Probes" mono>
              {hop.mtr
                ? `${hop.mtr.sent} sent · ${hop.mtr.lossPct}% lost · best ${fmtMs(hop.mtr.best)} · avg ${fmtMs(hop.mtr.avg)} · worst ${fmtMs(hop.mtr.worst)} ms`
                : `${hop.rtts.map((x) => (x === null ? "*" : fmtMs(x))).join("  ·  ")} ms`}
            </Fact>
          ) : null}
          {s.stretch === 0 &&
          s.added !== undefined &&
          s.added >= 1 &&
          r.rtt !== undefined &&
          s.added < r.rtt - 0.05 ? (
            <Fact label="Adds" mono>
              +{fmtMs(s.added)} ms over the hop before
            </Fact>
          ) : null}
        </dl>
      </div>
    </div>
  );
}

export function RouteRun({
  runKey,
  summary,
  target,
  cursor,
  onPick,
  onKeyDown,
  optionId,
  label,
}: {
  /** The scan's id: the sweep plays once per scan per visit. */
  runKey: string;
  summary: PathSummary;
  target?: string;
  cursor: number;
  onPick: (index: number) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  optionId: (n: number) => string;
  label: string;
}) {
  const rows = summary.rows;
  const steps = useMemo(() => runLayout(rows, summary.realLossFrom), [rows, summary.realLossFrom]);
  const moves = useFxMoves();
  const track = useRef<HTMLDivElement>(null);
  const beam = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState(false);
  const [shown, setShown] = useState(rows.length);
  const shownRef = useRef(shown);
  shownRef.current = shown;

  const play = () => {
    setShown(0);
    setRunning(true);
  };
  const finish = () => {
    setRunning(false);
    setShown(rows.length);
  };

  useEffect(() => {
    if (!moves || played.has(runKey)) return;
    played.add(runKey);
    play();
    // Only on first sight of this scan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  useEffect(() => {
    if (!moves && running) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves]);

  useAnimationFrame((t) => {
    const p = t / sweepSeconds(rows.length);
    const box = track.current;
    const probe = beam.current;
    if (box && probe) {
      const top = box.getBoundingClientRect().top;
      const ys = [...box.querySelectorAll<HTMLElement>("[data-run-node]")].map((el) => {
        const b = el.getBoundingClientRect();
        return b.top + b.height / 2 - top;
      });
      const ts = [0, ...steps.map((s) => s.at)];
      let k = 0;
      while (k < ts.length - 2 && (ts[k + 1] ?? 1) < p) k++;
      const t0 = ts[k] ?? 0;
      const t1 = ts[k + 1] ?? 1;
      const f = t1 > t0 ? Math.min(1, Math.max(0, (p - t0) / (t1 - t0))) : 1;
      const y = (ys[k] ?? 0) + ((ys[k + 1] ?? ys[k] ?? 0) - (ys[k] ?? 0)) * f;
      probe.style.transform = `translateY(${y}px)`;
    }
    const count = steps.filter((s) => s.at <= p + 1e-6).length;
    if (count > shownRef.current) {
      const fresh = steps.slice(shownRef.current, count);
      const last = fresh[fresh.length - 1];
      sfx(last?.kind === "silent" ? "glitch" : last?.kind === "destination" ? "success" : "tick");
      shownRef.current = count;
      setShown(count);
    }
    if (p >= 1.06) {
      if (!summary.reached) sfx("warning");
      finish();
    }
  }, running);

  // The chosen hop opens beneath itself: keep it in view as the arrows move.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const r = rows[cursor];
    if (r) document.getElementById(optionId(r.hop.n))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor]);

  const probing = running ? rows[Math.min(shown, rows.length - 1)] : undefined;
  const firstWire = wireColor(steps[0]?.wireIn, steps[0]?.zone);
  // Your computer is on your network too: when the trace starts there, its gate opens above You, not after.
  const homeFirst = steps[0]?.gate === "home";
  const endWire = wireColor("gap", undefined);

  return (
    <section className="run" aria-label="Route" data-running={running ? "" : undefined}>
      <div className="run-status">
        <span className="run-status-text" aria-live="polite">
          {running ? (
            <>
              <b>Tracing</b>
              <span className="run-mono">
                TTL {pad2(probing?.hop.n ?? 1)} → {probing ? addrOf(probing) : ""}
              </span>
            </>
          ) : summary.reached ? (
            <b>Trace complete</b>
          ) : (
            <>
              <b>Trace ended early</b>
              <span>{target ?? "The target"} never answered</span>
            </>
          )}
        </span>
        {moves ? (
          running ? (
            <Button size="sm" tone="ghost" onClick={finish}>
              Skip
            </Button>
          ) : (
            <Button size="sm" tone="ghost" onClick={play} title="Run the trace again, hop by hop">
              <RotateCcw size={14} aria-hidden />
              Replay
            </Button>
          )
        ) : null}
      </div>

      <div className="run-track" ref={track}>
        {running ? (
          <div className="run-beam" ref={beam} aria-hidden>
            <span className="run-beam-scan" />
            <span className="run-beam-dot" />
          </div>
        ) : null}

        {homeFirst && rows[0] ? (
          <div className="run-start">
            <Gate zone="home" lineId={`${optionId(rows[0].hop.n)}-gate`} />
          </div>
        ) : null}
        <div className="run-hop run-you" style={{ "--w-out-c": firstWire } as CSSProperties}>
          <span className="run-node" data-run-node data-kind="you" aria-hidden />
          <span className="run-n" aria-hidden>
            00
          </span>
          <span className="run-who">
            <span className="run-addr">You</span>
            <span className="run-sub">This computer, sending the probes</span>
          </span>
          <span className="run-ms">
            <b>0</b>
            <small> ms</small>
          </span>
        </div>

        <ol
          className="run-hops"
          role="listbox"
          tabIndex={0}
          aria-label={label}
          aria-activedescendant={rows[cursor] ? optionId(rows[cursor].hop.n) : undefined}
          onKeyDown={(e) => {
            if (running) finish();
            onKeyDown(e);
          }}
        >
          {rows.map((r, i) => {
            const s = steps[i];
            if (!s) return null;
            const selected = i === cursor;
            const pending = i >= shown;
            const ms = r.rtt !== undefined && !r.silent ? fmtMs(r.rtt) : undefined;
            const nextZone = steps[i + 1]?.zone;
            return (
              <li
                key={r.hop.n}
                id={optionId(r.hop.n)}
                role="option"
                aria-selected={selected}
                aria-describedby={
                  [
                    s.gate ? `${optionId(r.hop.n)}-gate` : "",
                    selected && !running ? `${optionId(r.hop.n)}-more` : "",
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                className="run-step"
                data-kind={s.kind}
                data-zone={s.zone}
                data-in={s.wireIn}
                data-out={s.wireOut}
                data-selected={selected ? "" : undefined}
                data-pending={pending ? "" : undefined}
                style={
                  {
                    "--w-in-c": wireColor(s.wireIn, s.zone),
                    "--w-out-c":
                      i === rows.length - 1 && !summary.reached
                        ? endWire
                        : wireColor(s.wireOut, nextZone),
                  } as CSSProperties
                }
                onClick={() => {
                  if (running) finish();
                  onPick(i);
                }}
              >
                {s.stretch > 0 ? (
                  <div className="run-link" style={{ height: s.stretch }}>
                    {s.jump ? (
                      <span className="run-jump">
                        <b>+{s.jump.ms} ms</b>
                        <span>a long link: up to {s.jump.km.toLocaleString("en")} km of fibre</span>
                      </span>
                    ) : s.added !== undefined ? (
                      <span className="run-jump" data-quiet="" aria-hidden>
                        <b>+{fmtMs(s.added)} ms</b>
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {s.gate && !(i === 0 && homeFirst) ? (
                  <Gate zone={s.gate} lineId={`${optionId(r.hop.n)}-gate`} />
                ) : null}
                <div className="run-hop">
                  <span className="run-node" data-run-node aria-hidden />
                  {selected && !running ? <span className="run-lock" aria-hidden /> : null}
                  <span className="run-n">
                    <span data-sr-only>Hop </span>
                    {pad2(r.hop.n)}
                  </span>
                  <span className="run-who">
                    <span className="run-addr" aria-hidden={r.silent || undefined}>
                      {running && !pending && !r.silent ? (
                        <Decoded>{addrOf(r)}</Decoded>
                      ) : (
                        addrOf(r)
                      )}
                    </span>
                    {(r.hop.name && r.hop.ip) || s.tags.length ? (
                      <span className="run-sub">
                        {r.hop.name && r.hop.ip ? (
                          <span className="run-mono">{r.hop.ip}</span>
                        ) : null}
                        {s.tags.map((t) => (
                          <span key={t.text} className="run-tag" data-tone={t.tone}>
                            {t.text}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </span>
                  <span className="run-ms">
                    {ms ? (
                      <>
                        <b>{ms}</b>
                        <small> ms</small>
                      </>
                    ) : (
                      <b>—</b>
                    )}
                  </span>
                </div>
                {selected && !running ? (
                  <Inspect r={r} s={s} id={`${optionId(r.hop.n)}-more`} />
                ) : null}
              </li>
            );
          })}
        </ol>
        {!running && rows[cursor] && steps[cursor] ? (
          <section data-sr-only aria-label={`Hop ${pad2(rows[cursor].hop.n)} in detail`}>
            <Inspect r={rows[cursor]} s={steps[cursor]} />
          </section>
        ) : null}

        {!summary.reached && shown >= rows.length ? (
          <div className="run-end">
            <span className="run-node" data-kind="end" aria-hidden />
            <span className="run-end-text">
              <b>The trace stops here</b>
              <span>
                The last hop is not {target ?? "the target"}. Many networks and servers do not
                answer probes at all, so this alone is not a fault: if a browser or ping can reach
                it, the path works.
              </span>
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
