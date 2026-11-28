/**
 * The probe's DNS console, laid out like a zone file: one row per record type, its answer in plain view. A row's
 * right edge says whether Cloudflare and Google agree (CF = G, or CF ≠ G in yellow) and how long the answer may still
 * be cached, running down live. Nothing needs a legend, and nothing needs a click to be seen.
 *
 * Picking a row locks onto it: the row says what the record is for, and opens beneath into the decoded records
 * (MX priority, CAA rule, SOA timers, which resolver gave which), the question as `dig` prints it, and the two
 * resolvers' responses side by side. Up and down step between rows, Escape lets go.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import {
  DNS_TYPE_LIST,
  PROVIDERS,
  probeDns,
  probeDnsType,
  type ProbeSession,
  type Provider,
} from "#src/live/probe.ts";
import {
  advertisesH3,
  DNS_TYPES,
  dnsStatus,
  parseHttps,
  RRSIG,
  type DnsResult,
  type DnsType,
} from "#src/live/probe-model.ts";
import type { Remote } from "#src/store.ts";
import { useAccordionKeys } from "#src/ui/lib/keys.ts";
import { Decoded } from "#src/ui/molecules/decoded.tsx";
import {
  brief,
  cacheLeft,
  clock,
  dnssecOf,
  expiresIn,
  noRecords,
  readRecord,
  recordChange,
  recordNote,
  RECORD_INFO,
  rowLabel,
  rowOf,
  verdict,
  type MergedRecord,
  type Pair,
  type TypeRow,
} from "./dns-model";

const HOST: Record<Provider, string> = { Cloudflare: "cloudflare-dns.com", Google: "dns.google" };

/** The time now, once a second. */
function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** How soon watching may ask one type again, at least: a zero TTL must not become a flood of questions. */
const WATCH_FLOOR = 15_000;

/** What changed in a type's answer, the last time it did. */
type Change = { at: number; times: number; added: MergedRecord[]; removed: MergedRecord[] };

/**
 * Watching: each record type is asked again once its cache time runs out, and an answer that differs from the one
 * before is kept as a change. Big sites rotate addresses this way, and a record being moved shows up as it happens.
 * Changes are noticed whether or not watching is on (Ask again shows them too); only the asking needs it.
 */
function useWatch(session: ProbeSession, rows: TypeRow[], now: number, on: boolean) {
  const seen = useRef(new Map<DnsType, MergedRecord[]>());
  const asked = useRef(new Map<DnsType, number>());
  const [changes, setChanges] = useState<Partial<Record<DnsType, Change>>>({});

  // A new probe starts afresh.
  useEffect(() => {
    seen.current.clear();
    asked.current.clear();
    setChanges({});
  }, [session.startedAt]);

  useEffect(() => {
    for (const row of rows) {
      if (row.state !== "ready") continue;
      const before = seen.current.get(row.type);
      seen.current.set(row.type, row.records);
      if (!before) continue;
      const { added, removed } = recordChange(before, row.records);
      if (added.length || removed.length)
        setChanges((all) => ({
          ...all,
          [row.type]: { at: Date.now(), times: (all[row.type]?.times ?? 0) + 1, added, removed },
        }));
    }
  }, [rows]);

  useEffect(() => {
    if (!on) return;
    for (const row of rows) {
      if (row.state !== "ready") continue;
      const left = expiresIn(session.dns[row.type], now);
      if (left === undefined || left > 0) continue;
      if (Date.now() - (asked.current.get(row.type) ?? 0) < WATCH_FLOOR) continue;
      asked.current.set(row.type, Date.now());
      probeDnsType(session.domain, row.type);
    }
  }, [on, now, rows, session]);

  return changes;
}

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** How many records a collapsed row names before it says "+N". */
const BRIEF = 3;

/** A padlock, shut when validated. Decorative: the words say it too. */
function Lock({ shut }: { shut: boolean }) {
  return (
    <svg className="dnsz-lock" viewBox="0 0 12 14" aria-hidden focusable="false">
      <path d={shut ? "M3 6V4a3 3 0 0 1 6 0v2" : "M3 6V4a3 3 0 0 1 5.8-1"} />
      <rect x="1.5" y="6" width="9" height="7" />
    </svg>
  );
}

/** The row's right edge: whether the two resolvers agree, and the cache time left on the shorter of the two. */
function Meta({ row, pair, now }: { row: TypeRow; pair: Pair; now: number }) {
  const left = PROVIDERS.flatMap((p) =>
    pair[p].status === "ready" ? [cacheLeft(pair[p].data, now)] : [],
  ).filter((c) => c !== undefined);
  const soonest = left.length
    ? left.reduce((a, b) => (b.left / b.ttl < a.left / a.ttl ? b : a))
    : undefined;
  const cmp =
    row.state === "loading"
      ? "CF · G"
      : row.state === "failed"
        ? "error"
        : row.agree === "differ"
          ? "CF ≠ G"
          : row.agree
            ? "CF = G"
            : "";
  return (
    <span className="dnsz-meta" aria-hidden>
      {row.ad ? <Lock shut /> : null}
      <span
        className="dnsz-cmp"
        data-tone={row.state === "failed" || row.agree === "differ" ? "flag" : undefined}
      >
        {cmp}
      </span>
      <span className="dnsz-ttl" data-expired={soonest && soonest.left <= 0 ? "" : undefined}>
        {soonest ? (
          <>
            <i>
              <b
                style={{
                  width: `${Math.max(0, Math.min(1, soonest.left / (soonest.ttl || 1))) * 100}%`,
                }}
              />
            </i>
            {soonest.left > 0 ? clock(soonest.left) : "expired"}
          </>
        ) : null}
      </span>
    </span>
  );
}

/** The whole console: a one-line summary and the zone. */
export function DnsConsole({
  session,
  open,
  setOpen,
  paused,
}: {
  session: ProbeSession;
  /** The row that is open, held by the pane so its trace can open one. */
  open: DnsType | undefined;
  setOpen: (type: DnsType | undefined) => void;
  /** The pane is hidden: watching asks nothing until it shows again. */
  paused: boolean;
}) {
  const [why, setWhy] = useState(false);
  const [watching, setWatching] = useState(false);
  const now = useNow();
  const keys = useAccordionKeys(DNS_TYPE_LIST, open, setOpen);
  const rows = useMemo(
    () => DNS_TYPE_LIST.map((type) => rowOf(type, session.dns[type])),
    [session.dns],
  );
  const changes = useWatch(session, rows, now, watching && !paused);
  const done = rows.filter((r) => r.state === "ready" || r.state === "failed").length;
  const answered = rows.filter((r) => r.state === "ready");
  const differ = answered.filter((r) => r.agree === "differ").length;
  const dnssec = dnssecOf(answered);

  return (
    <div className="dnsz" data-dns-console>
      <div className="dnsz-summary">
        <p aria-live="polite">
          {done < rows.length ? (
            <>
              Asking Cloudflare and Google for {rows.length} record types
              <span className="dnsz-count">
                {done}/{rows.length}
              </span>
            </>
          ) : !answered.length ? (
            <>
              <strong data-tone="flag">No answers</strong> from Cloudflare or Google. Check your
              connection, then press Probe again.
            </>
          ) : differ ? (
            <>
              <strong data-tone="flag">
                {differ} of {answered.length}
              </strong>{" "}
              record types differ between Cloudflare and Google.
            </>
          ) : answered.length === rows.length ? (
            <>
              <strong>All {rows.length}</strong> record types match between Cloudflare and Google.
            </>
          ) : (
            <>
              <strong>
                {answered.length} of {rows.length}
              </strong>{" "}
              record types answered, and they match between Cloudflare and Google.
            </>
          )}
        </p>
        <span className="dnsz-tools">
          {/* Watching compares answers as their cache times run out: with none, there is nothing to watch. */}
          {done === rows.length && answered.length ? (
            <button
              type="button"
              className="dnsz-dnssec dnsz-watch"
              aria-pressed={watching}
              onClick={() => setWatching(!watching)}
              title="Ask each record type again when its cache time runs out, and mark what changes"
            >
              {watching ? "Watching for changes" : "Watch for changes"}
            </button>
          ) : null}
          {dnssec ? (
            <button
              type="button"
              className="dnsz-dnssec"
              data-dnssec={dnssec}
              aria-expanded={why}
              onClick={() => setWhy(!why)}
            >
              <Lock shut={dnssec !== "none"} />
              {dnssec === "all"
                ? "DNSSEC validated"
                : dnssec === "some"
                  ? "DNSSEC partly validated"
                  : "Not DNSSEC-validated"}
            </button>
          ) : null}
        </span>
      </div>
      {why ? (
        <p className="dnsz-why">
          {dnssec === "none"
            ? "Neither resolver set the AD (authenticated data) bit on any answer. Both validate DNSSEC, so this usually means the zone is not signed. A signed zone that failed validation would answer SERVFAIL instead."
            : dnssec === "all"
              ? "Both resolvers set the AD (authenticated data) bit: they checked the zone’s signatures up the chain to the DNS root and they hold. You are trusting the resolver’s word for it, over an encrypted connection."
              : "Only some answers carry the AD (authenticated data) bit. A lock marks each type that validated; open one to see which resolver set it."}
        </p>
      ) : null}

      <ul className="dnsz-zone" aria-label={`DNS records for ${session.domain}`}>
        {rows.map((row) => {
          const isOpen = open === row.type;
          // Each short form once: two Microsoft 365 tokens read as one "Microsoft 365 token".
          const unique = [...new Map(row.records.map((r) => [brief(r), r])).entries()];
          const listed = unique.slice(0, BRIEF);
          return (
            <li
              key={row.type}
              className="dnsz-row"
              data-dns-row={row.type}
              data-state={row.state}
              data-empty={row.records.length ? undefined : ""}
              data-open={isOpen ? "" : undefined}
            >
              <button
                ref={keys.headRef(row.type)}
                type="button"
                className="dnsz-head"
                aria-expanded={isOpen}
                aria-controls={`dnsz-detail-${row.type}`}
                onClick={() => setOpen(isOpen ? undefined : row.type)}
                onKeyDown={(event) => keys.onKeyDown(event, row.type)}
              >
                <span data-sr-only>
                  {rowLabel(row)}
                  {changes[row.type] ? `, changed at ${timeOf(changes[row.type]?.at ?? 0)}` : ""}
                </span>
                <span className="dnsz-type" aria-hidden>
                  {row.type}
                  <small>{RECORD_INFO[row.type].name}</small>
                </span>
                <span className="dnsz-values" aria-hidden>
                  {isOpen ? (
                    <span className="dnsz-what">{RECORD_INFO[row.type].what}</span>
                  ) : row.records.length ? (
                    <>
                      {listed.map(([text, r]) => (
                        <span
                          key={r.key}
                          className="dnsz-value"
                          data-only={r.by.length < 2 && row.split ? "" : undefined}
                        >
                          {text}
                        </span>
                      ))}
                      {unique.length > BRIEF ? (
                        <span className="dnsz-more">+{unique.length - BRIEF}</span>
                      ) : null}
                    </>
                  ) : (
                    <span className="dnsz-none">{noRecords(row)}</span>
                  )}
                  {changes[row.type] ? <span className="dnsz-changed">changed</span> : null}
                </span>
                <Meta row={row} pair={session.dns[row.type]} now={now} />
              </button>
              {isOpen ? (
                <Detail
                  row={row}
                  domain={session.domain}
                  pair={session.dns[row.type]}
                  now={now}
                  change={changes[row.type]}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HttpsHints({ data }: { data: string }) {
  const record = parseHttps(data);
  if (!record.decoded) return <Decoded className="dnsz-rec-value">{data}</Decoded>;
  const h3 = advertisesH3(record);
  const proto = (alpn: string) =>
    alpn.startsWith("h3")
      ? "HTTP/3"
      : alpn === "h2"
        ? "HTTP/2"
        : alpn === "http/1.1"
          ? "HTTP/1.1"
          : "";
  return (
    <div className="dnsz-hints">
      <ul>
        {record.alpn.map((alpn) => (
          <li key={alpn} data-tone={alpn.startsWith("h3") ? "signal" : undefined}>
            {alpn}
            <span>{proto(alpn)}</span>
          </li>
        ))}
        <li>
          ECH<span>{record.ech ? "keys present" : "none"}</span>
        </li>
        {record.ipv4.length ? (
          <li>
            ipv4hint<span>{record.ipv4.join(", ")}</span>
          </li>
        ) : null}
        {record.ipv6.length ? (
          <li>
            ipv6hint<span>{record.ipv6.join(", ")}</span>
          </li>
        ) : null}
      </ul>
      {h3 ? <p>Offered in DNS; it does not show this browser used HTTP/3.</p> : null}
    </div>
  );
}

/** How many records an open row lists before it asks. */
const LIMIT = 8;

/** An open row: the decoded records, the question, the two resolvers side by side, and what it means. */
function Detail({
  row,
  domain,
  pair,
  now,
  change,
}: {
  row: TypeRow;
  domain: string;
  pair: Pair;
  now: number;
  change?: Change;
}) {
  const [all, setAll] = useState(false);
  const listed = all ? row.records : row.records.slice(0, LIMIT);
  const said = verdict(row, pair);
  return (
    <div className="dnsz-detail" id={`dnsz-detail-${row.type}`}>
      {row.records.length ? (
        <ol className="dnsz-recs" aria-label={`${row.type} records`}>
          {listed.map((r) => {
            const read = readRecord(r.type, r.data);
            const note = recordNote(r, row.type, domain);
            return (
              <li key={r.key} data-only={r.by.length === 1 ? r.by[0] : undefined}>
                {r.type === DNS_TYPES.HTTPS ? (
                  <HttpsHints data={r.data} />
                ) : (
                  <Decoded className="dnsz-rec-value">
                    {r.type === DNS_TYPES.CNAME ? `→ ${read.value}` : read.value}
                  </Decoded>
                )}
                {row.split ? (
                  <span className="dnsz-rec-by">
                    {r.by.length === 2 ? "both" : `${r.by[0]} only`}
                  </span>
                ) : null}
                {note ? <p className="dnsz-rec-note">{note}</p> : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {row.records.length > LIMIT ? (
        <Button size="sm" tone="ghost" className="dnsz-all" onClick={() => setAll(!all)}>
          {all ? `Show the first ${LIMIT}` : `Show all ${row.records.length}`}
        </Button>
      ) : null}

      <div className="dnsz-ask">
        <p
          className="dnsz-question"
          title="The question both resolvers were sent, as dig prints it"
        >
          <span>Asked both</span>
          <code>
            {domain}. IN {row.type}
          </code>
        </p>
        <table className="dnsz-resolvers">
          <thead>
            <tr>
              <td />
              {PROVIDERS.map((p) => (
                <th key={p} scope="col">
                  {p}
                  <small>{HOST[p]}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Response</th>
              {PROVIDERS.map((p) => (
                <td key={p}>
                  <Response provider={p} value={pair[p]} domain={domain} type={row.type} />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">DNSSEC</th>
              {PROVIDERS.map((p) => {
                const v = pair[p];
                return (
                  <td key={p} data-tone={v.status === "ready" && v.data.ad ? "ok" : undefined}>
                    {v.status !== "ready"
                      ? "—"
                      : v.data.ad
                        ? "validated (AD 1)"
                        : "not validated (AD 0)"}
                  </td>
                );
              })}
            </tr>
            <tr>
              <th scope="row">Cached for</th>
              {PROVIDERS.map((p) => (
                <td key={p}>
                  <Cache provider={p} value={pair[p]} now={now} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      {change ? (
        <p className="dnsz-change">
          {`Changed at ${timeOf(change.at)}${change.times > 1 ? `, ${change.times} times so far` : ""}.`}
          {change.added.map((r) => (
            <code key={`+${r.key}`} data-change="added">
              + {brief(r)}
            </code>
          ))}
          {change.removed.map((r) => (
            <code key={`-${r.key}`} data-change="removed">
              <span data-sr-only>gone: </span>− {brief(r)}
            </code>
          ))}
        </p>
      ) : null}
      <div className="dnsz-foot">
        <p className="dnsz-verdict" data-tone={said.tone}>
          {said.text}
        </p>
        <Button
          size="sm"
          tone="ghost"
          disabled={row.state === "loading"}
          onClick={() => probeDnsType(domain, row.type)}
        >
          Ask again
        </Button>
      </div>
    </div>
  );
}

/** One resolver's response code and record count, or why there is none. */
function Response({
  provider,
  value,
  domain,
  type,
}: {
  provider: Provider;
  value: Remote<DnsResult>;
  domain: string;
  type: DnsType;
}) {
  if (value.status === "ready") {
    const count = value.data.answers.filter((r) => r.type !== RRSIG).length;
    return (
      <>
        <span data-tone={value.data.status === 0 ? undefined : "flag"}>
          {dnsStatus(value.data.status)}
        </span>
        <span className="dnsz-dim">
          {" · "}
          {count === 1 ? "1 record" : `${count} records`}
        </span>
      </>
    );
  }
  if (value.status === "failed")
    return (
      <span className="dnsz-failed">
        <span data-tone="flag">{value.error}</span>
        <RetryOne
          label={`Ask ${provider} again`}
          retryAt={value.retryAt}
          run={() => void probeDns(domain, type, provider)}
        />
      </span>
    );
  return (
    <span className="dnsz-wait">{value.status === "loading" ? "Asking…" : "Not asked yet"}</span>
  );
}

/** One resolver's cache time, as a bar draining in real time. */
function Cache({
  provider,
  value,
  now,
}: {
  provider: Provider;
  value: Remote<DnsResult>;
  now: number;
}) {
  if (value.status !== "ready") return <>—</>;
  const c = cacheLeft(value.data, now);
  if (!c) return <span className="dnsz-dim">not given</span>;
  const negative = !value.data.answers.some((r) => r.type !== RRSIG);
  return (
    <span className="dnsz-cache" data-expired={c.left <= 0 ? "" : undefined}>
      <span
        className="dnsz-cache-bar"
        role="meter"
        aria-label={`${provider} cache time left`}
        aria-valuemin={0}
        aria-valuemax={c.ttl}
        aria-valuenow={Math.max(0, Math.round(c.left))}
        aria-valuetext={c.left > 0 ? `${clock(c.left)} of ${clock(c.ttl)}` : "expired"}
      >
        <i style={{ width: `${c.ttl ? Math.max(0, Math.min(1, c.left / c.ttl)) * 100 : 0}%` }} />
      </span>
      <span className="dnsz-cache-time">
        {c.left > 0 ? clock(c.left) : "expired"}
        {negative ? <small> (the “no”)</small> : null}
      </span>
    </span>
  );
}

function RetryOne({ label, retryAt, run }: { label: string; retryAt?: number; run: () => void }) {
  const now = useNow();
  const held = retryAt !== undefined && retryAt > now;
  return (
    <Button size="sm" tone="ghost" disabled={held} onClick={run} aria-label={label}>
      {held ? `Retry in ${clock((retryAt - now) / 1000)}` : "Retry"}
    </Button>
  );
}
