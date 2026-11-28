/**
 * The probe's trace, at the head of the pane: the domain, then one branch per thing the probe finds out, each saying
 * what it means in a line as its sources answer (and how long they took), then the checks across sources.
 *
 * Pointing at a branch scans it; picking it locks on and reads out the particulars beneath, with the source, the one
 * thing not to read into it, and a way to the raw records. Up and down step between branches, Escape lets go. The
 * value decodes in, glyph by glyph, at CyberSpec's full FX level. It is the Bytes pane's scan, lock and readout.
 */
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { findings, factsOf, type Source } from "#src/live/probe-insights.ts";
import {
  probeCertificates,
  probeDnsType,
  probeNetwork,
  probeRdap,
  type ProbeSession,
} from "#src/live/probe.ts";
import { addresses, type DnsType } from "#src/live/probe-model.ts";
import { readoutOf, traceOf, type TraceId, type TraceNode } from "#src/live/probe-trace.ts";
import { useAccordionKeys } from "#src/ui/lib/keys.ts";
import { useDecoded, useFxLevel } from "#src/ui/lib/motion.ts";
import { usePaneBody } from "#src/ui/molecules/pane-body.tsx";

const TYPES: Partial<Record<TraceId, DnsType[]>> = {
  dns: ["NS"],
  mail: ["MX", "TXT"],
  web: ["HTTPS"],
  services: ["TXT"],
};

/** Ask a branch's failed sources again. */
function retry(id: TraceId, session: ProbeSession) {
  if (id === "registry") return void probeRdap(session.domain);
  if (id === "certs") return void probeCertificates(session.domain);
  if (id === "network") {
    const ips = addresses(
      Object.values(session.dns.A)
        .concat(Object.values(session.dns.AAAA))
        .flatMap((r) => (r.status === "ready" ? [r.data] : [])),
    );
    for (const ip of ips)
      if (session.networks[ip]?.status !== "ready") void probeNetwork(session.domain, ip);
    if (!ips.length) for (const t of ["A", "AAAA"] as const) probeDnsType(session.domain, t);
    return;
  }
  for (const type of TYPES[id] ?? []) probeDnsType(session.domain, type);
}

const ms = (n?: number) =>
  n === undefined ? undefined : n < 1000 ? `${n} ms` : `${(n / 1000).toFixed(1)} s`;

/** What a branch says in its value column, decoding in once it has an answer. */
function Value({ node, fx }: { node: TraceNode; fx: boolean }) {
  const text =
    node.state === "ready"
      ? (node.value ?? "")
      : node.state === "loading"
        ? `asking ${node.source}`
        : node.state === "failed"
          ? "no answer"
          : "not asked";
  const shown = useDecoded(text, fx && node.state === "ready");
  return (
    <span className="ptr-value" data-state={node.state}>
      <span aria-hidden>{shown}</span>
      <span data-sr-only>{text}</span>
      {node.state === "ready" && node.detail ? <small>{node.detail}</small> : null}
    </span>
  );
}

function ProbeReadout({
  node,
  session,
  onRecords,
  onSection,
  onRelease,
}: {
  node: TraceNode;
  session: ProbeSession;
  onRecords: (type: DnsType) => void;
  onSection: (name: "certs") => void;
  onRelease: () => void;
}) {
  const read = node.state === "ready" ? readoutOf(node.id, session) : { rows: [] };
  // Wake when a rate-limited source may be asked again, so its button comes back on time.
  const [, wake] = useState(0);
  useEffect(() => {
    const wait = node.retryAt ? node.retryAt - Date.now() : 0;
    if (wait <= 0) return;
    const id = setTimeout(() => wake((n) => n + 1), wait + 50);
    return () => clearTimeout(id);
  }, [node.retryAt]);
  return (
    <section className="ptr-ro" id={`ptr-ro-${node.id}`} aria-label={`${node.label}: particulars`}>
      <div className="ptr-ro-bar">
        <p>
          via {node.source}
          {node.ms !== undefined ? <span> · answered in {ms(node.ms)}</span> : null}
        </p>
        <button
          type="button"
          className="ptr-ro-close"
          onClick={onRelease}
          aria-label={`Close ${node.label}`}
          title="Close (Esc)"
        >
          <X size={14} aria-hidden />
        </button>
      </div>
      {node.state === "failed" ? (
        <div className="ptr-ro-failed">
          <p>{node.error ?? "The source did not answer."}</p>
          {/* A rate-limited source refuses until its retry time; the button says when that is. */}
          <Button
            size="sm"
            tone="ghost"
            disabled={!!node.retryAt && node.retryAt > Date.now()}
            onClick={() => retry(node.id, session)}
          >
            {node.retryAt && node.retryAt > Date.now()
              ? `Ask again after ${new Date(node.retryAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
              : "Ask again"}
          </Button>
        </div>
      ) : null}
      {read.rows.length ? (
        <dl className="ptr-ro-rows">
          {read.rows.map((row, k) => (
            <div key={`${row.label}-${k}`} title={row.hint}>
              <dt data-mono={row.monoLabel ? "" : undefined}>{row.label}</dt>
              <dd data-mono={row.mono ? "" : undefined}>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {read.caveat ? <p className="ptr-ro-caveat">{read.caveat}</p> : null}
      {read.records || read.section ? (
        <div className="ptr-ro-go">
          {read.records ? (
            <Button size="sm" tone="ghost" onClick={() => onRecords(read.records as DnsType)}>
              {`Show the ${read.records} records`}
            </Button>
          ) : null}
          {read.section ? (
            <Button size="sm" tone="ghost" onClick={() => onSection("certs")}>
              Show the certificates
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const sourcesText = (sources: readonly Source[]) => sources.join(" + ");

export function ProbeTrace({
  session,
  onRecords,
}: {
  session: ProbeSession;
  /** Open a record type's row in the DNS console. */
  onRecords: (type: DnsType) => void;
}) {
  const [locked, setLocked] = useState<TraceId>();
  const body = usePaneBody();
  const fx = useFxLevel() === "full";
  const nodes = traceOf(session);
  const keys = useAccordionKeys(
    nodes.map((n) => n.id),
    locked,
    setLocked,
  );
  const checks = findings(factsOf(session));
  const answered = nodes.filter((n) => n.state === "ready").length;
  const waiting = nodes.filter((n) => n.state === "loading").length;
  const slowest = Math.max(0, ...nodes.flatMap((n) => (n.ms === undefined ? [] : [n.ms])));

  /** Bring a part of this probe into view, within this pane. */
  const reveal = (selector: string) =>
    requestAnimationFrame(() => {
      const el = body?.current?.querySelector<HTMLElement>(selector);
      el?.scrollIntoView({ block: "start", behavior: fx ? "smooth" : "auto" });
      el?.focus({ preventScroll: true });
    });

  return (
    <section className="ptr" aria-label={`What the probe found about ${session.domain}`}>
      <p className="ptr-root">
        <span className="ptr-domain">{session.domain}</span>
        <span className="ptr-status" aria-live="polite">
          {waiting
            ? `${answered} of ${nodes.length} answered · asking ${waiting} more`
            : `${answered} of ${nodes.length} answered${slowest ? ` · slowest ${ms(slowest)}` : ""}`}
        </span>
      </p>
      <ul className="ptr-tree" data-busy={waiting ? "" : undefined}>
        {nodes.map((node) => {
          const isLocked = locked === node.id;
          return (
            <li
              key={node.id}
              className="ptr-node"
              data-state={node.state}
              data-tone={node.tone}
              data-locked={isLocked ? "" : undefined}
            >
              <button
                ref={keys.headRef(node.id)}
                type="button"
                className="ptr-head"
                aria-expanded={isLocked}
                aria-controls={isLocked ? `ptr-ro-${node.id}` : undefined}
                aria-keyshortcuts="ArrowUp ArrowDown Home End Escape"
                onClick={() => setLocked(isLocked ? undefined : node.id)}
                onKeyDown={(event) => keys.onKeyDown(event, node.id)}
              >
                <span className="ptr-wire" aria-hidden />
                <span className="ptr-label">{node.label}</span>
                <Value node={node} fx={fx} />
                <span className="ptr-ms">{ms(node.ms)}</span>
              </button>
              {isLocked ? (
                <ProbeReadout
                  node={node}
                  session={session}
                  onRecords={(type) => {
                    onRecords(type);
                    reveal(`[data-dns-row="${type}"] .dnsz-head`);
                  }}
                  onSection={(name) => reveal(`[data-probe-section="${name}"]`)}
                  onRelease={() => {
                    setLocked(undefined);
                    keys.focus(node.id);
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {checks.length ? (
        <ul className="ptr-checks" aria-label="Checks across sources">
          {checks.map((check) => (
            <li key={check.id} data-tone={check.tone}>
              <p>
                <strong>{check.title}.</strong> {check.detail}
              </p>
              <span>{sourcesText(check.sources)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
