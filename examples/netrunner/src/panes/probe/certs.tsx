/**
 * Certificates from the public logs as a timeline: each certificate a bar from its not-before to its not-after
 * date, on one axis with today marked. Within its dates it is cyan, yellow when it ends within 30 days, grey once
 * it has expired, an outline before it starts; a revoked one is struck through in the accent. Pick a bar (click,
 * or the arrow keys) to read the certificate below; every certificate is also in the table under the timeline.
 */
import { useState, type KeyboardEvent } from "react";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { DataTable } from "#src/vendor/cyberspec/components/ui/data-table.tsx";
import { CERT_WINDOW_LABEL, certificateWindow, type Certificate } from "#src/live/probe-model.ts";
import { DAY } from "#src/format.ts";

/** How close to its end a valid certificate is called "expiring soon". */
const SOON_DAYS = 30;

const expiringSoon = (cert: Pick<Certificate, "before" | "after">, now = Date.now()) =>
  certificateWindow(cert, now) === "valid" && Date.parse(cert.after) - now <= SOON_DAYS * DAY;

export type CertTone = "valid" | "soon" | "expired" | "not-yet" | "unreadable";

export function certTone(cert: Pick<Certificate, "before" | "after">, now = Date.now()): CertTone {
  const window = certificateWindow(cert, now);
  return window === "valid" && expiringSoon(cert, now) ? "soon" : window;
}

/**
 * The timeline's axis and rows: the span of every readable certificate and now, each row's start and width as a
 * fraction of it, newest first. Pure, for the tests.
 */
export function certTimeline(certs: readonly Certificate[], now = Date.now()) {
  const readable = certs.filter(
    (c) => Number.isFinite(Date.parse(c.before)) && Number.isFinite(Date.parse(c.after)),
  );
  const from = Math.min(now, ...readable.map((c) => Date.parse(c.before)));
  const to = Math.max(now, ...readable.map((c) => Date.parse(c.after)));
  const span = Math.max(DAY, to - from);
  const rows = [...readable]
    .sort((a, b) => Date.parse(b.before) - Date.parse(a.before))
    .map((cert) => ({
      cert,
      start: (Date.parse(cert.before) - from) / span,
      width: (Date.parse(cert.after) - Date.parse(cert.before)) / span,
      tone: certTone(cert, now),
    }));
  // Ticks at the start of each year, or of each quarter when the span is under two years.
  const ticks: { at: number; label: string }[] = [];
  const quarterly = span < 2 * 365 * DAY;
  const first = new Date(from);
  const cursor = new Date(
    Date.UTC(first.getUTCFullYear(), quarterly ? Math.floor(first.getUTCMonth() / 3) * 3 : 0, 1),
  );
  while (cursor.getTime() <= to) {
    const t = cursor.getTime();
    if (t >= from)
      ticks.push({
        at: (t - from) / span,
        label:
          quarterly && cursor.getUTCMonth() !== 0
            ? `Q${cursor.getUTCMonth() / 3 + 1}`
            : String(cursor.getUTCFullYear()),
      });
    cursor.setUTCMonth(cursor.getUTCMonth() + (quarterly ? 3 : 12));
  }
  return {
    from,
    to,
    now: (now - from) / span,
    rows,
    ticks,
    unreadable: certs.length - readable.length,
  };
}

const date = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : iso;
};

function daysLeft(cert: Certificate, now: number): string {
  const days = Math.round((Date.parse(cert.after) - now) / DAY);
  return days >= 0 ? `${days} days left` : `ended ${-days} days ago`;
}

const TONE_TEXT: Record<CertTone, string> = {
  valid: "within its dates",
  soon: `ends within ${SOON_DAYS} days`,
  expired: "expired",
  "not-yet": "not yet valid",
  unreadable: "dates not understood",
};

export function CertTimeline({ certs }: { certs: readonly Certificate[] }) {
  const now = Date.now();
  const line = certTimeline(certs, now);
  const [picked, setPicked] = useState<string>();
  const chosen = line.rows.find((r) => r.cert.id === picked)?.cert ?? line.rows[0]?.cert;
  const index = line.rows.findIndex((r) => r.cert.id === chosen?.id);
  const move = (event: KeyboardEvent<HTMLUListElement>) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    const jump = event.key === "Home" ? 0 : event.key === "End" ? line.rows.length - 1 : undefined;
    if (!step && jump === undefined) return;
    event.preventDefault();
    const next = line.rows[jump ?? Math.max(0, Math.min(line.rows.length - 1, index + step))];
    if (!next) return;
    setPicked(next.cert.id);
    event.currentTarget
      .querySelector<HTMLButtonElement>(`[data-cert="${CSS.escape(next.cert.id)}"]`)
      ?.focus();
  };
  const counts = (tone: CertTone) => line.rows.filter((r) => r.tone === tone).length;
  return (
    <div className="live-certline">
      <ul className="live-certline-legend" aria-label="Certificates by date window">
        <li data-tone="valid">within dates · {counts("valid")}</li>
        <li data-tone="soon">
          ends within {SOON_DAYS} days · {counts("soon")}
        </li>
        <li data-tone="expired">expired · {counts("expired")}</li>
        {counts("not-yet") ? (
          <li data-tone="not-yet">not yet valid · {counts("not-yet")}</li>
        ) : null}
      </ul>
      <div className="live-certline-field">
        <div className="live-certline-axis" aria-hidden>
          {line.ticks.map((t) => (
            <span key={`${t.at}-${t.label}`} style={{ left: `${t.at * 100}%` }}>
              {t.label}
            </span>
          ))}
          <span className="live-certline-now-label" style={{ left: `${line.now * 100}%` }}>
            today
          </span>
        </div>
        <div className="live-certline-scroll">
          <div className="live-certline-grid" aria-hidden>
            {line.ticks.map((t) => (
              <i key={`${t.at}-${t.label}`} style={{ left: `${t.at * 100}%` }} />
            ))}
            <i className="live-certline-now" style={{ left: `${line.now * 100}%` }} />
          </div>
          <ul
            className="live-certline-rows"
            aria-label="Certificates on a timeline, newest first"
            onKeyDown={move}
          >
            {line.rows.map((r, i) => {
              const on = r.cert.id === chosen?.id;
              return (
                <li key={r.cert.id}>
                  <button
                    type="button"
                    data-cert={r.cert.id}
                    data-tone={r.tone}
                    data-revoked={r.cert.revoked || undefined}
                    aria-pressed={on}
                    tabIndex={on || (index === -1 && i === 0) ? 0 : -1}
                    aria-label={`${r.cert.issuer}, ${date(r.cert.before)} to ${date(r.cert.after)}, ${TONE_TEXT[r.tone]}${r.cert.revoked ? ", revoked" : ""}`}
                    onClick={() => setPicked(r.cert.id)}
                  >
                    <span
                      className="live-certline-bar"
                      style={{ left: `${r.start * 100}%`, width: `max(3px, ${r.width * 100}%)` }}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {chosen ? (
        <article className="live-cert-card" data-tone={certTone(chosen, now)} aria-live="polite">
          <header>
            <h4>{chosen.issuer}</h4>
            <Badge tone={certificateWindow(chosen, now) === "valid" ? "mute" : "flag"}>
              {CERT_WINDOW_LABEL[certificateWindow(chosen, now)]}
              {certificateWindow(chosen, now) === "valid" ? ` · ${daysLeft(chosen, now)}` : ""}
            </Badge>
          </header>
          <dl className="live-facts">
            <div>
              <dt>Not before</dt>
              <dd>{chosen.before}</dd>
            </div>
            <div>
              <dt>Not after</dt>
              <dd>{chosen.after}</dd>
            </div>
            <div>
              <dt>Revocation reported by source</dt>
              <dd>
                {chosen.revoked === undefined
                  ? "Unknown"
                  : chosen.revoked
                    ? "Revoked"
                    : "Not marked revoked"}
              </dd>
            </div>
            <div>
              <dt>SAN / DNS names · {chosen.names.length}</dt>
              <dd>{chosen.names.join(" · ") || "Not expanded by source"}</dd>
            </div>
          </dl>
        </article>
      ) : null}
      {line.unreadable ? (
        <p className="live-note">
          {line.unreadable} certificates had dates this page could not read; they are in the table.
        </p>
      ) : null}
      <details className="live-discoveries">
        <summary>Every certificate as a table · {certs.length}</summary>
        <DataTable<Certificate>
          caption="Certificates in this response, as the source lists them"
          rowLabel={(c) => `${c.issuer}, ${date(c.before)} to ${date(c.after)}`}
          rows={[...certs]}
          columns={[
            { id: "issuer", header: "Issuer", rowHeader: true, cell: (c) => c.issuer },
            { id: "before", header: "Not before", cell: (c) => date(c.before) },
            { id: "after", header: "Not after", cell: (c) => date(c.after) },
            {
              id: "window",
              header: "Window",
              cell: (c) => `${TONE_TEXT[certTone(c, now)]}${c.revoked ? " · revoked" : ""}`,
            },
            { id: "names", header: "Names", numeric: true, cell: (c) => c.names.length },
          ]}
        />
      </details>
    </div>
  );
}
